const mongoose = require('mongoose');
const Booking = require('../models/Booking');
const Event = require('../models/Event');
const { issueOTP, authorizeOTP, consumeOTP } = require('../services/otp');
const notifyConfirmed = require('../services/confirmationEmail');
const { fail, route } = require('../utils/http');
const v = require('../utils/validation');

exports.sendBookingOTP = route(async (req, res) => {
  const eventId = v.id(req.body.eventId);
  const event = await Event.findOne({ _id: eventId, archivedAt: null, date: { $gt: new Date() }, availableSeats: { $gt: 0 } });
  if (!event) fail(409, 'Event is unavailable or sold out.');
  if (await Booking.exists({ userId: req.user._id, eventId, active: true })) fail(409, 'You already have an active booking.');
  res.json({ ...await issueOTP(req.user, 'booking', eventId), message: 'Verification code sent.' });
});

exports.bookEvent = route(async (req, res) => {
  const eventId = v.id(req.body.eventId);
  const verification = { challengeId: req.body.challengeId, code: req.body.otp, purpose: 'booking', userId: req.user._id, target: eventId };
  await authorizeOTP(verification);
  const booking = await mongoose.connection.transaction(async session => {
    const challenge = await consumeOTP({ ...verification, session });
    if (!challenge) fail(400, 'Verification code expired or already used.');
    // Write the event as well as the booking to serialize against archive/edit/approval.
    // Pending requests do not deduct a seat.
    const event = await Event.findOneAndUpdate({ _id: eventId, archivedAt: null, date: { $gt: new Date() }, availableSeats: { $gt: 0 } },
      { $inc: { bookingRevision: 1 } }, { returnDocument: 'after', session });
    if (!event) fail(409, 'Event is unavailable or sold out.');
    if (await Booking.exists({ userId: req.user._id, eventId, active: true }).session(session)) fail(409, 'You already have an active booking.');
    const [created] = await Booking.create([{ userId: req.user._id, eventId, amount: event.ticketPrice, status: 'pending', active: true }], { session });
    return created;
  });
  res.status(201).json({ message: 'Booking request submitted. Wait for admin approval.', booking });
});

exports.confirmBooking = route(async (req, res) => {
  const id = v.id(req.params.id);
  const booking = await mongoose.connection.transaction(async session => {
    const original = await Booking.findOne({ _id: id, status: 'pending', active: true }).session(session);
    if (!original) fail(409, 'Only pending bookings can be approved.');
    // Atomic conditional decrement prevents overselling; both writes commit or roll back together.
    const event = await Event.findOneAndUpdate(
      { _id: original.eventId, archivedAt: null, date: { $gt: new Date() }, availableSeats: { $gt: 0 } },
      { $inc: { availableSeats: -1, bookingRevision: 1 } }, { returnDocument: 'after', session });
    if (!event) fail(409, 'Event unavailable or no seats remain.');
    const free = original.amount === 0;
    const result = await Booking.findOneAndUpdate({ _id: id, status: 'pending', active: true },
      { $set: { status: free ? 'confirmed' : 'awaiting_payment', paymentStatus: 'not_paid',
        paymentMethod: free ? 'free' : 'none', confirmationEmailStatus: free ? 'pending' : 'not_required' } },
      { returnDocument: 'after', session, runValidators: true });
    if (!result) fail(409, 'Booking status changed.');
    return result;
  });
  if (booking.status === 'confirmed') await notifyConfirmed(booking._id);
  res.json({ message: booking.status === 'confirmed' ? 'Free booking confirmed.' : 'Seat reserved. User can now complete test payment.', booking });
});

exports.getMyBookings = route(async (req, res) => {
  const filter = req.user.role === 'admin' ? {} : { userId: req.user._id };
  const page = v.number(req.query.page ?? 1, 'page', 1, 100000, true);
  const pageSize = 30;
  let query = Booking.find(filter).populate('eventId', 'title date location category totalSeats availableSeats image archivedAt').sort({ createdAt: -1, _id: -1 }).skip((page - 1) * pageSize).limit(pageSize);
  if (req.user.role === 'admin') query = query.populate('userId', 'name email');
  const [items, total] = await Promise.all([query, Booking.countDocuments(filter)]);
  let metrics;
  if (req.user.role === 'admin') {
    const [paid, pendingRequests] = await Promise.all([
      Booking.aggregate([
        { $match: { status: 'confirmed', paymentStatus: 'paid', paymentMethod: 'razorpay_test', amount: { $gt: 0 } } },
        { $group: { _id: '$userId', amount: { $sum: '$amount' } } },
        { $group: { _id: null, totalRevenue: { $sum: '$amount' }, paidClients: { $sum: 1 } } }
      ]), Booking.countDocuments({ status: 'pending' })
    ]);
    metrics = { totalRevenue: paid[0]?.totalRevenue || 0, paidClients: paid[0]?.paidClients || 0, pendingRequests };
  }
  res.json({ items, total, page, pageSize, metrics });
});
exports.cancelBooking = route(async (req, res) => {
  const id = v.id(req.params.id);
  await mongoose.connection.transaction(async session => {
    const booking = await Booking.findById(id).session(session);
    if (!booking) fail(404, 'Booking not found.');
    if (booking.userId.toString() !== req.user.id && req.user.role !== 'admin') fail(403, 'Not authorized.');
    if (!booking.active || booking.status === 'cancelled') fail(409, 'Already cancelled.');
    // An issued checkout may still capture money. Do not free its seat or silently promise a refund.
    if (booking.paymentStatus === 'paid' || booking.orderState !== 'not_created') fail(409, 'Payment/order requires reconciliation. Contact the administrator; no automatic refund is available.');
    const release = ['confirmed', 'awaiting_payment'].includes(booking.status);
    const updated = await Booking.findOneAndUpdate({ _id: id, status: booking.status, active: true, paymentStatus: 'not_paid', orderState: 'not_created' },
      { $set: { status: 'cancelled', active: false } }, { returnDocument: 'after', session });
    if (!updated) fail(409, 'Booking changed.');
    if (release) {
      const event = await Event.findOneAndUpdate({ _id: booking.eventId, $expr: { $lt: ['$availableSeats', '$totalSeats'] } },
        { $inc: { availableSeats: 1, bookingRevision: 1 } }, { session });
      if (!event) fail(409, 'Seat count requires administrator reconciliation.');
    }
  });
  res.json({ message: 'Booking cancelled.' });
});
exports.retryEmail = route(async (req, res) => {
  const id = v.id(req.params.id);
  await notifyConfirmed(id);
  const booking = await Booking.findById(id).select('confirmationEmailStatus');
  if (!booking) fail(404, 'Booking not found.');
  res.json({ confirmationEmailStatus: booking.confirmationEmailStatus });
});

const crypto = require('node:crypto');
const Booking = require('../models/Booking');
const Event = require('../models/Event');
const { provider, minor, finalizeCaptured, matchesCapturedPayment } = require('../services/payments');
const { paymentSignature, sameHex } = require('../utils/crypto');
const { route, fail } = require('../utils/http');
const v = require('../utils/validation');

async function ownedBooking(req) {
  const id = v.id(req.body.bookingId);
  const booking = await Booking.findOne({ _id: id, userId: req.user._id, active: true });
  if (!booking) fail(404, 'Booking not found.');
  return booking;
}
const orderResponse = booking => ({ orderId: booking.razorpayOrderId, amount: minor(booking.amount), currency: 'INR', keyId: process.env.RAZORPAY_KEY_ID });
exports.createTestOrder = route(async (req, res) => {
  const booking = await ownedBooking(req);
  if (booking.status !== 'awaiting_payment' || booking.amount <= 0) fail(409, 'Booking must be approved and awaiting payment.');
  const razorpay = provider();
  if (booking.orderState === 'created' && booking.razorpayOrderId) return res.json(orderResponse(booking));
  if (!await Event.exists({ _id: booking.eventId, archivedAt: null, date: { $gt: new Date() } })) fail(409, 'Event no longer accepts new payments.');
  const claimed = await Booking.findOneAndUpdate({ _id: booking._id, status: 'awaiting_payment', orderState: 'not_created', active: true }, { $set: { orderState: 'creating' } }, { returnDocument: 'after' });
  if (!claimed) fail(409, 'Order creation already in progress. Try again shortly or contact support.');
  let order;
  try {
    order = await razorpay.orders.create({ amount: minor(claimed.amount), currency: 'INR', receipt: String(claimed._id), notes: { bookingId: String(claimed._id) } });
  } catch {
    // No order ID was exposed to the client, so a retry can safely establish a new canonical order.
    await Booking.updateOne({ _id: claimed._id, orderState: 'creating' }, { $set: { orderState: 'not_created' } });
    fail(502, 'Unable to create a test order.');
  }
  if (!order?.id || order.amount !== minor(claimed.amount) || order.currency !== 'INR') {
    fail(502, 'Unexpected provider response. Contact support.');
  }
  const updated = await Booking.findOneAndUpdate({ _id: claimed._id, orderState: 'creating', status: 'awaiting_payment' },
    { $set: { orderState: 'created', razorpayOrderId: order.id } }, { returnDocument: 'after', runValidators: true });
  if (!updated) fail(409, 'Order requires reconciliation.');
  res.status(201).json(orderResponse(updated));
});
exports.verifyPayment = route(async (req, res) => {
  const booking = await ownedBooking(req);
  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = req.body;
  const razorpay = provider();
  if (!booking.razorpayOrderId || booking.orderState !== 'created' || orderId !== booking.razorpayOrderId || typeof paymentId !== 'string' || !/^pay_[A-Za-z0-9]+$/.test(paymentId) ||
      !sameHex(paymentSignature(booking.razorpayOrderId, paymentId), signature)) fail(400, 'Payment signature is invalid.');
  const payment = await razorpay.payments.fetch(paymentId);
  const result = await finalizeCaptured(booking, payment);
  res.json({ message: 'Test payment verified. Booking confirmed.', booking: result });
});
exports.reconcilePayment = route(async (req, res) => {
  const booking = await ownedBooking(req);
  if (booking.status === 'confirmed' && booking.paymentStatus === 'paid') return res.json({ message: 'Payment already verified.', booking });
  if (!booking.razorpayOrderId || booking.status !== 'awaiting_payment') fail(409, 'No issued order to reconcile.');
  const items = await provider().orders.fetchPayments(booking.razorpayOrderId);
  const payment = items.items?.find(p => matchesCapturedPayment(booking, p));
  if (!payment) fail(409, 'No captured test payment found yet.');
  const result = await finalizeCaptured(booking, payment);
  res.json({ message: 'Test payment verified. Booking confirmed.', booking: result });
});
exports.webhook = route(async (req, res) => {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !Buffer.isBuffer(req.body)) fail(503, 'Webhook not configured.');
  const expected = crypto.createHmac('sha256', secret).update(req.body).digest('hex');
  if (!sameHex(expected, req.headers['x-razorpay-signature'])) fail(400, 'Invalid webhook signature.');
  let event;
  try { event = JSON.parse(req.body.toString('utf8')); } catch { fail(400, 'Invalid webhook payload.'); }
  if (event.event !== 'payment.captured') return res.json({ received: true });
  const data = event.payload?.payment?.entity;
  if (typeof data?.id !== 'string' || !/^pay_[A-Za-z0-9]+$/.test(data.id) || typeof data.order_id !== 'string') fail(400, 'Invalid payment data.');
  const booking = await Booking.findOne({ razorpayOrderId: data.order_id });
  if (!booking) return res.json({ received: true }); // unrelated account order
  const payment = await provider().payments.fetch(data.id);
  await finalizeCaptured(booking, payment);
  res.json({ received: true });
});

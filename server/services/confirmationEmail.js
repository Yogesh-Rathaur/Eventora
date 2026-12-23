const Booking = require('../models/Booking');
const { sendBookingEmail } = require('../utils/email');
// Email is not part of the seat/payment transaction. Record its result; manual retries are safe
// for booking state, but can produce duplicate notifications if delivery succeeded before a crash.
async function notify(bookingId) {
  const booking = await Booking.findOne({ _id: bookingId, status: 'confirmed', confirmationEmailStatus: { $in: ['pending', 'failed'] } })
    .populate('userId', 'name email').populate('eventId', 'title');
  if (!booking?.userId || !booking.eventId) return;
  try {
    await sendBookingEmail(booking.userId.email, booking.userId.name, booking.eventId.title);
    await Booking.updateOne({ _id: bookingId }, { $set: { confirmationEmailStatus: 'sent' } });
  } catch {
    await Booking.updateOne({ _id: bookingId, confirmationEmailStatus: { $ne: 'sent' } }, { $set: { confirmationEmailStatus: 'failed' } });
  }
}
async function notifyConfirmed(bookingId) {
  try { await notify(bookingId); }
  catch { console.error('Confirmation notification could not be recorded; inspect pending status.'); }
}
module.exports = notifyConfirmed;

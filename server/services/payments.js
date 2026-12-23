const { fail } = require('../utils/http');
const Booking = require('../models/Booking');
const notifyConfirmed = require('./confirmationEmail');
function provider() {
  const key = process.env.RAZORPAY_KEY_ID;
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!key?.startsWith('rzp_test_') || !secret) fail(503, 'Razorpay test mode is not configured.');
  return new (require('razorpay'))({ key_id: key, key_secret: secret });
}
const minor = amount => Math.round(amount * 100);
function matchesCapturedPayment(booking, payment) {
  return payment?.status === 'captured' && payment.order_id === booking.razorpayOrderId &&
    payment.currency === 'INR' && payment.amount === minor(booking.amount) && typeof payment.id === 'string' &&
    !payment.amount_refunded;
}
async function finalizeCaptured(booking, payment) {
  if (!matchesCapturedPayment(booking, payment)) fail(409, 'Payment is not captured for this booking and amount.');
  const updated = await Booking.findOneAndUpdate({ _id: booking._id, status: 'awaiting_payment', active: true, razorpayOrderId: payment.order_id, paymentStatus: 'not_paid' },
    { $set: { status: 'confirmed', paymentStatus: 'paid', paymentMethod: 'razorpay_test', razorpayPaymentId: payment.id, paidAt: new Date(), confirmationEmailStatus: 'pending' } },
    { returnDocument: 'after', runValidators: true });
  if (updated) { await notifyConfirmed(updated._id); return updated; }
  const existing = await Booking.findOne({ _id: booking._id, status: 'confirmed', paymentStatus: 'paid', razorpayPaymentId: payment.id });
  if (existing) return existing; // retry/webhook is idempotent
  fail(409, 'Booking cannot be finalized. Contact support for reconciliation.');
}
module.exports = { provider, minor, matchesCapturedPayment, finalizeCaptured };

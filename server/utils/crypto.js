const crypto = require('node:crypto');
const digestOTP = (challengeId, code, secret = process.env.OTP_SECRET) =>
  crypto.createHmac('sha256', secret).update(challengeId + ':' + code).digest('hex');
const paymentSignature = (orderId, paymentId, secret = process.env.RAZORPAY_KEY_SECRET) =>
  crypto.createHmac('sha256', secret).update(orderId + '|' + paymentId).digest('hex');
function sameHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !/^[a-f0-9]{64}$/i.test(a) || !/^[a-f0-9]{64}$/i.test(b)) return false;
  return crypto.timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}
module.exports = { digestOTP, paymentSignature, sameHex };

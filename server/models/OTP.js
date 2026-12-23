const mongoose = require('mongoose');
const otpSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  purpose: { type: String, enum: ['login', 'register', 'booking'], required: true },
  target: { type: String, default: '' }, // booking event ID, otherwise empty
  challengeId: { type: String, required: true, unique: true },
  digest: { type: String, required: true, select: false },
  createdAt: { type: Date, required: true },
  expiresAt: { type: Date, required: true, expires: 0 },
  attempts: { type: Number, default: 0 },
  consumed: { type: Boolean, default: false }
});
otpSchema.index({ userId: 1, purpose: 1, target: 1 }, { unique: true });
module.exports = mongoose.model('OTPChallenge', otpSchema);

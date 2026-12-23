const mongoose = require('mongoose');
const bookingSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  eventId: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
  status: { type: String, enum: ['pending', 'awaiting_payment', 'confirmed', 'cancelled'], default: 'pending' },
  active: { type: Boolean, required: true, default: true },
  paymentStatus: { type: String, enum: ['paid', 'not_paid'], default: 'not_paid' },
  paymentMethod: { type: String, enum: ['none', 'free', 'razorpay_test'], default: 'none' },
  amount: { type: Number, required: true, min: 0 },
  bookedAt: { type: Date, default: Date.now },
  orderState: { type: String, enum: ['not_created', 'creating', 'created'], default: 'not_created' },
  razorpayOrderId: { type: String },
  razorpayPaymentId: { type: String },
  paidAt: Date,
  confirmationEmailStatus: { type: String, enum: ['not_required', 'pending', 'sent', 'failed'], default: 'not_required' }
}, { timestamps: true });
bookingSchema.index({ userId: 1, eventId: 1 }, { unique: true, partialFilterExpression: { active: true } });
bookingSchema.index({ razorpayOrderId: 1 }, { unique: true, sparse: true });
bookingSchema.index({ razorpayPaymentId: 1 }, { unique: true, sparse: true });
bookingSchema.index({ userId: 1, createdAt: -1 });
bookingSchema.index({ eventId: 1, active: 1 });
module.exports = mongoose.model('Booking', bookingSchema);

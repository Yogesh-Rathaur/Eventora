const mongoose = require('mongoose');
const count = { type: Number, required: true, min: 0, max: 100000, validate: Number.isInteger };
const eventSchema = new mongoose.Schema({
  title: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, required: true, maxlength: 4000 },
  date: { type: Date, required: true, index: true },
  location: { type: String, required: true, maxlength: 200 },
  category: { type: String, required: true, maxlength: 80 },
  totalSeats: { ...count, min: 1 },
  availableSeats: { ...count, validate: { validator: function(value) {
    return Number.isInteger(value) && (this.totalSeats == null || value <= this.totalSeats);
  }, message: 'Available seats cannot exceed total seats and must be an integer.' } },
  image: { type: String, default: '', maxlength: 2048 },
  ticketPrice: { type: Number, required: true, default: 0, min: 0, max: 1000000 },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  archivedAt: { type: Date, default: null },
  bookingRevision: { type: Number, default: 0 }
}, { timestamps: true });
eventSchema.index({ archivedAt: 1, date: 1 });
eventSchema.pre('validate', function () {
  if (this.availableSeats > this.totalSeats) this.invalidate('availableSeats', 'Available seats cannot exceed total seats.');
});
module.exports = mongoose.model('Event', eventSchema);

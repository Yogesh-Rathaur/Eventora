const mongoose = require('mongoose');
const Event = require('../models/Event');
const Booking = require('../models/Booking');
const { fail, route } = require('../utils/http');
const v = require('../utils/validation');
async function listEvents(filter, req, sort, populate = false) {
  const page = v.number(req.query.page ?? 1, 'page', 1, 100000, true);
  const pageSize = 24;
  let query = Event.find(filter).sort(sort).skip((page - 1) * pageSize).limit(pageSize);
  if (populate) query = query.populate('createdBy', 'name');
  const [items, total] = await Promise.all([query, Event.countDocuments(filter)]);
  return { items, total, page, pageSize };
}
exports.getEvents = route(async (req, res) => {
  const filters = { archivedAt: null, date: { $gt: new Date() } };
  if (req.query.category !== undefined && req.query.category !== '') filters.category = v.text(req.query.category, 'category', 80);
  if (req.query.search !== undefined && req.query.search !== '') filters.title = { $regex: v.escapeRegex(v.text(req.query.search, 'search', 100)), $options: 'i' };
  res.json(await listEvents(filters, req, { date: 1, _id: 1 }, true));
});
exports.getAdminEvents = route(async (req, res) => {
  res.json(await listEvents({ archivedAt: null }, req, { date: -1, _id: -1 }));
});
exports.getEventById = route(async (req, res) => {
  const event = await Event.findOne({ _id: v.id(req.params.id), archivedAt: null }).populate('createdBy', 'name');
  if (!event) fail(404, 'Event not found.');
  res.json(event);
});
exports.createEvent = route(async (req, res) => {
  const fields = v.eventFields(req.body);
  const event = await Event.create({ ...fields, availableSeats: fields.totalSeats, createdBy: req.user._id });
  res.status(201).json(event);
});
exports.updateEvent = route(async (req, res) => {
  const id = v.id(req.params.id);
  const fields = v.eventFields(req.body);
  const event = await mongoose.connection.transaction(async session => {
    const current = await Event.findOne({ _id: id, archivedAt: null }).session(session);
    if (!current) fail(404, 'Event not found.');
    const allocated = current.totalSeats - current.availableSeats;
    if (allocated < 0 || fields.totalSeats < allocated) fail(409, 'New capacity cannot be below allocated seats.');
    Object.assign(current, fields, { availableSeats: fields.totalSeats - allocated });
    await current.save({ session });
    return current;
  });
  res.json(event);
});
exports.deleteEvent = route(async (req, res) => {
  const id = v.id(req.params.id);
  await mongoose.connection.transaction(async session => {
    const event = await Event.findOneAndUpdate({ _id: id, archivedAt: null }, { $set: { archivedAt: new Date() }, $inc: { bookingRevision: 1 } }, { session });
    if (!event) fail(404, 'Event not found.');
    if (await Booking.exists({ eventId: id, active: true }).session(session)) fail(409, 'Resolve active bookings before archiving this event.');
  });
  res.json({ message: 'Event archived. Historical booking details kept.' });
});

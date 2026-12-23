const { fail } = require('./http');
const text = (value, field, max = 200, min = 1) => {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) fail(400, 'Invalid ' + field + '.');
  return value.trim();
};
const email = v => {
  const s = text(v, 'email', 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)) fail(400, 'Invalid email.');
  return s;
};
const password = (v, registration = false) => {
  if (typeof v !== 'string' || !v || Buffer.byteLength(v, 'utf8') > 72 || (registration && v.length < 10)) fail(400, 'Password must be 10 or more characters (at most 72 UTF-8 bytes).');
  return v;
};
const id = v => {
  if (typeof v !== 'string' || !/^[a-f\d]{24}$/i.test(v)) fail(400, 'Invalid ID.');
  return v;
};
const number = (v, field, min, max, integer = false) => {
  if ((typeof v !== 'number' && typeof v !== 'string') || (typeof v === 'string' && !v.trim())) fail(400, 'Invalid ' + field + '.');
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n))) fail(400, 'Invalid ' + field + '.');
  return n;
};
const url = v => {
  if (v === undefined || v === '') return '';
  const s = text(v, 'image URL', 2048);
  try { const u = new URL(s); if (u.protocol !== 'https:' || u.username || u.password) throw Error(); }
  catch { fail(400, 'Image must be a valid HTTPS URL.'); }
  return s;
};
function eventFields(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) fail(400, 'Invalid event.');
  const date = new Date(text(body.date, 'date', 40));
  if (!Number.isFinite(date.getTime()) || date <= new Date()) fail(400, 'Choose a future event date.');
  const price = number(body.ticketPrice ?? 0, 'ticket price', 0, 1000000);
  if (price > 0 && price < 1) fail(400, 'A paid event must cost at least ₹1.');
  if (Math.abs(price * 100 - Math.round(price * 100)) > 0.000001) fail(400, 'Use at most two decimal places for price.');
  return { title: text(body.title, 'title', 120), description: text(body.description, 'description', 4000),
    date, location: text(body.location, 'location', 200), category: text(body.category, 'category', 80),
    totalSeats: number(body.totalSeats, 'total seats', 1, 100000, true), ticketPrice: price, image: url(body.image) };
}
const escapeRegex = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
module.exports = { text, email, password, id, number, url, eventFields, escapeRegex };

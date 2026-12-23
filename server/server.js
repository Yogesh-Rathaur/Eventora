require('dotenv').config();
const mongoose = require('mongoose');
const createApp = require('./app');
const models = ['User', 'Event', 'Booking', 'OTP', 'Session'].map(model => require('./models/' + model));
async function start() {
  for (const key of ['MONGO_URI', 'JWT_SECRET', 'OTP_SECRET', 'BREVO_API_KEY', 'BREVO_SENDER_EMAIL']) if (!process.env[key]) throw Error('Missing configuration: ' + key);
  if (process.env.JWT_SECRET.length < 32 || process.env.OTP_SECRET.length < 32 || process.env.JWT_SECRET === process.env.OTP_SECRET) throw Error('Use distinct random secrets of at least 32 characters.');
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000, autoIndex: false });
  const hello = await mongoose.connection.db.admin().command({ hello: 1 });
  if (!hello.setName && hello.msg !== 'isdbgrid') throw Error('MongoDB replica set or sharded cluster required for transactions.');
  const Booking = require('./models/Booking');
  if (await Booking.exists({ active: { $exists: false } })) throw Error('Legacy booking data found. Use a fresh test database or audit and migrate old records before starting.');
  for (const model of models) { await model.createCollection(); await model.createIndexes(); }
  const port = Number(process.env.PORT || 5000);
  createApp().listen(port, () => console.log('Eventora API listening on ' + port));
}
start().catch(async error => {
  // Do not log provider URLs, connection strings, or raw DB errors.
  console.error('Startup failed:', /^Missing configuration: |^Use distinct random|^MongoDB replica|^Legacy booking/.test(error.message) ? error.message : error.name);
  await mongoose.disconnect().catch(() => {});
  process.exitCode = 1;
});

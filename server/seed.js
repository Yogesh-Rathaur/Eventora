require('dotenv').config();
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const User = require('./models/User');
const v = require('./utils/validation');
(async () => {
  if (process.env.ALLOW_CREATE_ADMIN !== 'yes' || !process.env.MONGO_URI) throw Error('Explicit ALLOW_CREATE_ADMIN=yes and MONGO_URI required.');
  const email = v.email(process.env.ADMIN_EMAIL);
  const password = v.password(process.env.ADMIN_PASSWORD, true);
  await mongoose.connect(process.env.MONGO_URI);
  await User.init();
  if (await User.exists({ email })) throw Error('Account already exists. No changes made.');
  await User.create({ name: 'Administrator', email, password: await bcrypt.hash(password, 10), role: 'admin', isVerified: false });
  console.log('Admin created. First and every login requires the emailed code.');
})().catch(() => { console.error('Admin creation failed. Check explicit configuration or existing account.'); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());

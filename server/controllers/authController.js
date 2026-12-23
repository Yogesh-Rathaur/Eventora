const mongoose = require('mongoose');
const User = require('../models/User');
const Session = require('../models/Session');
const bcrypt = require('bcryptjs');
const { issueOTP, authorizeOTP, consumeOTP } = require('../services/otp');
const { createSession, publicUser } = require('../services/session');
const { fail, route } = require('../utils/http');
const v = require('../utils/validation');
exports.register = route(async (req, res) => {
  const name = v.text(req.body.name, 'name', 120);
  const email = v.email(req.body.email);
  const password = v.password(req.body.password, true);
  let user = await User.findOne({ email }).select('+password');
  // An unverified signup can recover by entering its original password and requesting a new code.
  if (user) {
    if (user.isVerified || !(await bcrypt.compare(password, user.password))) fail(409, 'Account already exists. Sign in instead.');
  } else {
    user = await User.create({ name, email, password: await bcrypt.hash(password, 10), role: 'user', isVerified: false });
  }
  const challenge = await issueOTP(user, 'register');
  res.status(201).json({ email, needsVerification: true, purpose: 'register', ...challenge, message: 'Verification code sent.' });
});
exports.login = route(async (req, res) => {
  const email = v.email(req.body.email);
  const password = v.password(req.body.password);
  const user = await User.findOne({ email }).select('+password');
  if (!user || !(await bcrypt.compare(password, user.password))) fail(401, 'Invalid credentials.');
  // All users AND admins must pass an email challenge after password verification.
  const challenge = await issueOTP(user, 'login');
  res.json({ email, needsVerification: true, purpose: 'login', ...challenge, message: 'Verification code sent.' });
});
exports.verifyOTP = route(async (req, res) => {
  const { challengeId, otp: code, purpose } = req.body;
  if (!['register', 'login'].includes(purpose)) fail(400, 'Invalid verification purpose.');
  await authorizeOTP({ challengeId, code, purpose });
  const result = await mongoose.connection.transaction(async session => {
    const challenge = await consumeOTP({ challengeId, code, purpose, session });
    if (!challenge) fail(400, 'Verification code expired or already used.');
    const user = await User.findOneAndUpdate({ _id: challenge.userId }, { isVerified: true }, { returnDocument: 'after', session });
    if (!user) fail(400, 'Account unavailable.');
    return createSession(user, session);
  });
  res.json(result);
});
exports.me = route(async (req, res) => res.json(publicUser(req.user)));
exports.logout = route(async (req, res) => {
  await Session.deleteOne({ jti: req.jti, userId: req.user._id });
  res.json({ message: 'Signed out.' });
});

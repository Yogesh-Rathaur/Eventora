const crypto = require('node:crypto');
const OTP = require('../models/OTP');
const { digestOTP, sameHex } = require('../utils/crypto');
const { sendOTPEmail } = require('../utils/email');
const { fail } = require('../utils/http');

async function issueOTP(user, purpose, target = '') {
  const now = new Date();
  const challengeId = crypto.randomBytes(32).toString('hex');
  const code = crypto.randomInt(100000, 1000000).toString();
  const expiresAt = new Date(now.getTime() + 300000);
  try {
    // A unique index plus conditional update also enforces resend cooldown across app instances.
    await OTP.findOneAndUpdate({ userId: user._id, purpose, target, createdAt: { $lte: new Date(now.getTime() - 60000) } },
      { $set: { challengeId, digest: digestOTP(challengeId, code), createdAt: now, expiresAt, attempts: 0, consumed: false } },
      { upsert: true, returnDocument: 'after', runValidators: true, setDefaultsOnInsert: true });
  } catch (err) {
    if (err.code === 11000) fail(429, 'Wait 60 seconds before requesting another code.');
    throw err;
  }
  try { await sendOTPEmail(user.email, code, purpose); }
  catch (err) {
    await OTP.deleteOne({ challengeId });
    throw err;
  }
  return { challengeId, expiresAt };
}

function otpFilter({ challengeId, purpose, userId, target = '' }) {
  const filter = { challengeId, purpose, target, consumed: false, expiresAt: { $gt: new Date() } };
  if (userId) filter.userId = userId;
  return filter;
}
async function authorizeOTP(input) {
  const { challengeId, code } = input;
  if (typeof challengeId !== 'string' || !/^[a-f0-9]{64}$/.test(challengeId) || typeof code !== 'string' || !/^\d{6}$/.test(code)) {
    fail(400, 'Invalid verification code.');
  }
  // Reserve one of FIVE attempts before checking the digest (also safe against parallel guesses).
  // This write is outside the later transaction, so unsuccessful attempts cannot roll back.
  const attempt = await OTP.findOneAndUpdate({ ...otpFilter(input), attempts: { $lt: 5 } },
    { $inc: { attempts: 1 } }, { returnDocument: 'after' }).select('+digest');
  if (!attempt || !sameHex(attempt.digest, digestOTP(challengeId, code))) fail(400, 'Invalid, expired or used verification code.');
}
async function consumeOTP(input) {
  const { challengeId, code, session } = input;
  // With a successful reserved attempt, atomically consume inside the business transaction.
  return OTP.findOneAndUpdate({ ...otpFilter(input), digest: digestOTP(challengeId, code) },
    { $set: { consumed: true } }, { returnDocument: 'after', ...(session ? { session } : {}) });
}
module.exports = { issueOTP, authorizeOTP, consumeOTP };

const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const Session = require('../models/Session');
const durationSeconds = 3600;
const publicUser = user => ({ _id: user.id, name: user.name, email: user.email, role: user.role });
async function createSession(user, session) {
  const jti = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + durationSeconds * 1000);
  await Session.create([{ jti, userId: user._id, expiresAt }], session ? { session } : {});
  return { ...publicUser(user), token: jwt.sign({ sub: user.id, jti }, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: durationSeconds, issuer: 'eventora', audience: 'eventora-client' }) };
}
module.exports = { createSession, publicUser };

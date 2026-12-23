const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Session = require('../models/Session');
const { fail, route } = require('../utils/http');
const protect = route(async (req, res, next) => {
  const header = req.headers.authorization;
  const match = typeof header === 'string' && /^Bearer ([^\s]+)$/.exec(header);
  if (!match) fail(401, 'Authentication required.');
  let decoded;
  try { decoded = jwt.verify(match[1], process.env.JWT_SECRET, { algorithms: ['HS256'], issuer: 'eventora', audience: 'eventora-client' }); }
  catch { fail(401, 'Session expired or invalid. Please sign in.'); }
  if (!decoded.sub || !decoded.jti) fail(401, 'Invalid session.');
  const active = await Session.exists({ jti: decoded.jti, userId: decoded.sub, expiresAt: { $gt: new Date() } });
  if (!active) fail(401, 'Session expired or revoked.');
  const user = await User.findById(decoded.sub);
  if (!user?.isVerified) fail(401, 'Account not verified.');
  req.user = user;
  req.jti = decoded.jti;
  next();
});
const admin = (req, res, next) => req.user?.role === 'admin' ? next() : next(new (require('../utils/http').HttpError)(403, 'Admin access required.'));
const regularUser = (req, res, next) => req.user?.role === 'user' ? next() : next(new (require('../utils/http').HttpError)(403, 'A regular user account is required.'));
module.exports = { protect, admin, regularUser };

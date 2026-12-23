// Single-process rate limiting. A shared store is needed when deploying multiple instances.
const { HttpError } = require('../utils/http');
function rateLimit(limit, windowMs) {
  const entries = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const key = req.user?.id || req.ip;
    for (const [k, v] of entries) if (v.until <= now) entries.delete(k);
    const current = entries.get(key) || { count: 0, until: now + windowMs };
    if (++current.count > limit) {
      res.set('Retry-After', String(Math.ceil((current.until - now) / 1000)));
      return next(new HttpError(429, 'Too many requests. Please try again later.'));
    }
    entries.set(key, current);
    next();
  };
}
module.exports = rateLimit;

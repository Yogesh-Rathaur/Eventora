class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const fail = (status, message) => { throw new HttpError(status, message); };
const route = fn => (req, res, next) => Promise.resolve().then(() => fn(req, res, next)).catch(next);function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err instanceof HttpError) return res.status(err.status).json({ message: err.message });
  if (err?.code === 11000) return res.status(409).json({ message: 'A matching record already exists.' });
  if (err?.name === 'ValidationError' || err?.name === 'CastError' || err?.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'Invalid request data.' });
  }
  if (err?.status === 413) return res.status(413).json({ message: 'Request too large.' });
  // Do not send raw DB/provider errors, credentials, or request contents to clients.
console.error('Request failed:', req.method, req.path, err?.name || 'Error', err?.code || '');

if (err instanceof TypeError) {
    console.error(err.stack?.split('\n').slice(1, 7).join('\n'));
}  return res.status(500).json({ message: 'Server error. Please try again.' });
}
module.exports = { fail, HttpError, route, errorHandler };

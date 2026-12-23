const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const { webhook } = require('./controllers/paymentController');
const { errorHandler, HttpError } = require('./utils/http');

const createApp = () => {
  const app = express();
  app.disable('x-powered-by');
  // Set exactly 1 only when your deployment topology has one trusted reverse proxy.
  if (process.env.TRUST_PROXY === '1') app.set('trust proxy', 1);
  app.use((req, res, next) => {
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store', 'X-Frame-Options': 'DENY' });
    next();
  });
  const origins = (process.env.FRONTEND_ORIGINS || 'http://localhost:5173').split(',').map(s => s.trim()).filter(Boolean);
  app.use(cors({ origin: (origin, done) => !origin || origins.includes(origin) ? done(null, true) : done(new HttpError(403, 'Origin not allowed.')) }));
  // Signature verification requires exact original raw bytes.
  app.post('/api/payments/webhook', express.raw({ type: 'application/json', limit: '100kb' }), webhook);
  app.use(express.json({ limit: '100kb' }));
  app.use((req, res, next) => {
    req.body ??= {};
    if (typeof req.body !== 'object' || Array.isArray(req.body)) return next(new HttpError(400, 'Expected a JSON object.'));
    next();
  });
  app.get('/api/health', (req, res) => res.status(mongoose.connection.readyState === 1 ? 200 : 503).json({ ready: mongoose.connection.readyState === 1 }));
  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/events', require('./routes/events'));
  app.use('/api/bookings', require('./routes/bookings'));
  app.use('/api/payments', require('./routes/payments'));
  app.use((req, res) => res.status(404).json({ message: 'Endpoint not found.' }));
  app.use(errorHandler);
  return app;
};
module.exports = createApp;

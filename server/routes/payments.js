const router = require('express').Router();
const { createTestOrder, verifyPayment, reconcilePayment } = require('../controllers/paymentController');
const { protect, regularUser } = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');
router.use(protect, regularUser, rateLimit(30, 15 * 60 * 1000));
router.post('/create-order', createTestOrder);
router.post('/verify', verifyPayment);
router.post('/reconcile', reconcilePayment);
module.exports = router;

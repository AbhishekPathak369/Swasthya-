const express = require('express');
const {
  getPaymentConfig,
  createPaymentOrder,
  verifyPayment,
  markPaymentFailed
} = require('../controllers/paymentController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const router = express.Router();

router.get('/config', protect, getPaymentConfig);
router.post('/create-order', protect, authorize('patient'), createPaymentOrder);
router.post('/verify', protect, authorize('patient'), verifyPayment);
router.post('/fail', protect, authorize('patient'), markPaymentFailed);

module.exports = router;

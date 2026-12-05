const express = require('express');
const {
  getDoctors,
  getDoctorById,
  updateDoctorProfile
} = require('../controllers/doctorController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const router = express.Router();

// Doctor self-profile management (must come before /:id)
router.put('/profile', protect, authorize('doctor'), updateDoctorProfile);
router.patch('/profile', protect, authorize('doctor'), updateDoctorProfile);

// Public doctor directory endpoints (never return password/email/mobile)
router.get('/', getDoctors);
router.get('/:id', getDoctorById);

module.exports = router;

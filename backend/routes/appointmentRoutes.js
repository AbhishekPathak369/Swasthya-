const express = require('express');
const {
  createAppointment,
  getPatientAppointments,
  getDoctorAppointments,
  updateAppointmentStatus,
  cancelAppointment,
  getAppointmentStats
} = require('../controllers/appointmentController');
const { protect } = require('../middleware/authMiddleware');
const { authorize } = require('../middleware/roleMiddleware');

const router = express.Router();

// Dashboard stats for logged-in user
router.get('/stats', protect, getAppointmentStats);

// Patient routes
router.post('/', protect, authorize('patient'), createAppointment);
router.get('/patient', protect, authorize('patient'), getPatientAppointments);
router.patch('/:id/cancel', protect, authorize('patient'), cancelAppointment);

// Doctor routes
router.get('/doctor', protect, authorize('doctor'), getDoctorAppointments);
router.patch('/:id/status', protect, authorize('doctor'), updateAppointmentStatus);

module.exports = router;

const mongoose = require('mongoose');
const Appointment = require('../models/Appointment');
const User = require('../models/User');

const DAY_NAMES = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday'
];

const DEFAULT_DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday'
];

const DEFAULT_SLOTS = [
  '09:00 AM',
  '10:00 AM',
  '11:00 AM',
  '02:00 PM',
  '03:00 PM',
  '04:00 PM'
];

const parseAppointmentDate = (rawDate) => {
  if (!rawDate || typeof rawDate !== 'string') return null;
  const trimmed = rawDate.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const utcDate = new Date(Date.UTC(year, month - 1, day));
  if (
    utcDate.getUTCFullYear() !== year ||
    utcDate.getUTCMonth() !== month - 1 ||
    utcDate.getUTCDate() !== day
  ) {
    return null;
  }

  return {
    utcDate,
    dateStr: `${match[1]}-${match[2]}-${match[3]}`,
    year,
    month,
    day
  };
};

const parseTimeSlotToMinutes = (slot) => {
  const m12 = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(slot);
  if (m12) {
    let hours = Number(m12[1]);
    const minutes = Number(m12[2]);
    const period = m12[3].toUpperCase();
    if (hours < 1 || hours > 12 || minutes < 0 || minutes > 59) return null;
    if (period === 'PM' && hours !== 12) hours += 12;
    if (period === 'AM' && hours === 12) hours = 0;
    return hours * 60 + minutes;
  }

  const m24 = /^(\d{1,2}):(\d{2})$/.exec(slot);
  if (m24) {
    const hours = Number(m24[1]);
    const minutes = Number(m24[2]);
    if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
    return hours * 60 + minutes;
  }

  return null;
};

const formatAppointment = (appt) => {
  const patientDoc = appt.patient && appt.patient._id ? appt.patient : null;
  const doctorDoc = appt.doctor && appt.doctor._id ? appt.doctor : null;
  const doctorProfile = doctorDoc?.doctorProfile || {};

  return {
    id: appt._id.toString(),
    _id: appt._id.toString(),
    patient: patientDoc
      ? {
          id: patientDoc._id.toString(),
          _id: patientDoc._id.toString(),
          name: patientDoc.name,
          email: patientDoc.email,
          mobile: patientDoc.mobile,
          avatar: patientDoc.avatar || ''
        }
      : appt.patient,
    doctor: doctorDoc
      ? {
          id: doctorDoc._id.toString(),
          _id: doctorDoc._id.toString(),
          name: doctorDoc.name,
          avatar: doctorDoc.avatar || '',
          specialization: doctorProfile.specialization || 'General Physician',
          qualification: doctorProfile.qualification || 'MBBS',
          consultationFee:
            typeof doctorProfile.consultationFee === 'number'
              ? doctorProfile.consultationFee
              : appt.consultationFee
        }
      : appt.doctor,
    date: appt.date instanceof Date ? appt.date.toISOString().slice(0, 10) : appt.date,
    timeSlot: appt.timeSlot,
    consultationFee: appt.consultationFee,
    notes: appt.notes || '',
    status: appt.status,
    paymentStatus: appt.paymentStatus,
    razorpayOrderId: appt.razorpayOrderId || '',
    createdAt: appt.createdAt,
    updatedAt: appt.updatedAt
  };
};

// POST /api/appointments (Patient only)
const createAppointment = async (req, res, next) => {
  try {
    const { doctorId, date, timeSlot, notes } = req.body;

    if (!doctorId || !mongoose.Types.ObjectId.isValid(doctorId)) {
      return res.status(400).json({ message: 'Please select a valid doctor' });
    }

    if (typeof timeSlot !== 'string' || !timeSlot.trim()) {
      return res.status(400).json({ message: 'Please select a valid time slot' });
    }
    const cleanedTimeSlot = timeSlot.trim();

    const parsedDate = parseAppointmentDate(date);
    if (!parsedDate) {
      return res.status(400).json({ message: 'Please provide a valid date (YYYY-MM-DD)' });
    }

    // Validate date/time is in the future
    const now = new Date();
    const todayLocalStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    if (parsedDate.dateStr < todayLocalStr) {
      return res.status(400).json({ message: 'Appointment date must be in the future' });
    }

    if (parsedDate.dateStr === todayLocalStr) {
      const slotMinutes = parseTimeSlotToMinutes(cleanedTimeSlot);
      const nowMinutes = now.getHours() * 60 + now.getMinutes();
      if (slotMinutes === null || slotMinutes <= nowMinutes) {
        return res.status(400).json({ message: 'Selected time slot must be in the future' });
      }
    }

    // Verify doctor exists and has doctor role
    const doctor = await User.findOne({ _id: doctorId, role: 'doctor' }).select('-password');
    if (!doctor) {
      return res.status(404).json({ message: 'Selected doctor not found' });
    }

    if (doctor._id.toString() === req.user._id.toString()) {
      return res.status(400).json({ message: 'You cannot book an appointment with yourself' });
    }

    const profile = doctor.doctorProfile || {};
    const availableDays =
      Array.isArray(profile.availableDays) && profile.availableDays.length > 0
        ? profile.availableDays
        : DEFAULT_DAYS;
    const availableTimeSlots =
      Array.isArray(profile.availableTimeSlots) && profile.availableTimeSlots.length > 0
        ? profile.availableTimeSlots
        : DEFAULT_SLOTS;

    const dayName = DAY_NAMES[parsedDate.utcDate.getUTCDay()];
    if (!availableDays.includes(dayName)) {
      return res.status(400).json({
        message: `Dr. ${doctor.name} is not available on ${dayName}`
      });
    }

    if (!availableTimeSlots.includes(cleanedTimeSlot)) {
      return res.status(400).json({
        message: 'Selected time slot is not among the doctor\'s available slots'
      });
    }

    // Prevent duplicate active bookings
    const existing = await Appointment.findOne({
      doctor: doctor._id,
      date: parsedDate.utcDate,
      timeSlot: cleanedTimeSlot,
      status: { $in: ['pending', 'accepted', 'completed'] }
    });

    if (existing) {
      return res.status(409).json({
        message: 'This time slot is already booked for the selected doctor and date'
      });
    }

    // Always use doctor's stored consultation fee (never trust frontend fee)
    const consultationFee =
      typeof profile.consultationFee === 'number' ? profile.consultationFee : 500;

    const cleanedNotes =
      typeof notes === 'string' ? notes.trim().slice(0, 500) : '';

    const appointment = await Appointment.create({
      patient: req.user._id,
      doctor: doctor._id,
      date: parsedDate.utcDate,
      timeSlot: cleanedTimeSlot,
      consultationFee,
      notes: cleanedNotes,
      status: 'pending',
      paymentStatus: 'pending'
    });

    const populated = await Appointment.findById(appointment._id)
      .populate('patient', 'name email mobile avatar')
      .populate('doctor', 'name avatar doctorProfile');

    return res.status(201).json({
      success: true,
      message: 'Appointment booked successfully',
      appointment: formatAppointment(populated)
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: 'This time slot is already booked for the selected doctor and date'
      });
    }
    next(error);
  }
};

// GET /api/appointments/patient (Patient only)
const getPatientAppointments = async (req, res, next) => {
  try {
    const appointments = await Appointment.find({ patient: req.user._id })
      .populate('doctor', 'name avatar doctorProfile')
      .populate('patient', 'name email mobile avatar')
      .sort({ date: -1, createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: appointments.length,
      appointments: appointments.map(formatAppointment)
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/appointments/doctor (Doctor only)
const getDoctorAppointments = async (req, res, next) => {
  try {
    const appointments = await Appointment.find({ doctor: req.user._id })
      .populate('patient', 'name email mobile avatar')
      .populate('doctor', 'name avatar doctorProfile')
      .sort({ date: 1, createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: appointments.length,
      appointments: appointments.map(formatAppointment)
    });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/appointments/:id/status (Doctor only)
const updateAppointmentStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid appointment ID' });
    }

    if (!['accepted', 'rejected', 'completed'].includes(status)) {
      return res.status(400).json({
        message: 'Status must be one of: accepted, rejected, completed'
      });
    }

    const appointment = await Appointment.findById(id);
    if (!appointment) {
      return res.status(404).json({ message: 'Appointment not found' });
    }

    if (appointment.doctor.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        message: 'Access denied. You can only manage your own appointments.'
      });
    }

    const allowedTransitions = {
      pending: ['accepted', 'rejected'],
      accepted: ['completed']
    };

    const allowedNext = allowedTransitions[appointment.status] || [];
    if (!allowedNext.includes(status)) {
      return res.status(400).json({
        message: `Cannot change appointment status from "${appointment.status}" to "${status}"`
      });
    }

    appointment.status = status;
    await appointment.save();

    const populated = await Appointment.findById(appointment._id)
      .populate('patient', 'name email mobile avatar')
      .populate('doctor', 'name avatar doctorProfile');

    return res.status(200).json({
      success: true,
      message: `Appointment ${status} successfully`,
      appointment: formatAppointment(populated)
    });
  } catch (error) {
    next(error);
  }
};

// PATCH /api/appointments/:id/cancel (Patient only)
const cancelAppointment = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid appointment ID' });
    }

    const appointment = await Appointment.findById(id);
    if (!appointment) {
      return res.status(404).json({ message: 'Appointment not found' });
    }

    if (appointment.patient.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        message: 'Access denied. You can only cancel your own appointments.'
      });
    }

    if (!['pending', 'accepted'].includes(appointment.status)) {
      return res.status(400).json({
        message: `Cannot cancel an appointment with status "${appointment.status}"`
      });
    }

    appointment.status = 'cancelled';
    await appointment.save();

    const populated = await Appointment.findById(appointment._id)
      .populate('patient', 'name email mobile avatar')
      .populate('doctor', 'name avatar doctorProfile');

    return res.status(200).json({
      success: true,
      message: 'Appointment cancelled successfully',
      appointment: formatAppointment(populated)
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/appointments/stats (Authenticated user)
const getAppointmentStats = async (req, res, next) => {
  try {
    const isDoctor = req.user.role === 'doctor';
    const filter = isDoctor ? { doctor: req.user._id } : { patient: req.user._id };
    const appointments = await Appointment.find(filter).lean();

    const totalAppointments = appointments.length;
    const upcomingAppointments = appointments.filter((a) =>
      ['pending', 'accepted'].includes(a.status)
    ).length;
    const completedAppointments = appointments.filter(
      (a) => a.status === 'completed'
    ).length;

    if (isDoctor) {
      const totalPatients = new Set(
        appointments.map((a) => a.patient.toString())
      ).size;
      const earnings = appointments
        .filter((a) => ['accepted', 'completed'].includes(a.status))
        .reduce((sum, a) => sum + (a.consultationFee || 0), 0);

      return res.status(200).json({
        success: true,
        stats: {
          totalAppointments,
          upcomingAppointments,
          completedAppointments,
          totalPatients,
          earnings
        }
      });
    }

    const doctorsConsulted = new Set(
      appointments
        .filter((a) => !['rejected', 'cancelled'].includes(a.status))
        .map((a) => a.doctor.toString())
    ).size;

    return res.status(200).json({
      success: true,
      stats: {
        totalAppointments,
        upcomingAppointments,
        completedAppointments,
        doctorsConsulted
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createAppointment,
  getPatientAppointments,
  getDoctorAppointments,
  updateAppointmentStatus,
  cancelAppointment,
  getAppointmentStats
};

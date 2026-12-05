const mongoose = require('mongoose');
const User = require('../models/User');

const VALID_DAYS = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday'
];

const formatDoctor = (doc) => {
  const profile = doc.doctorProfile || {};
  return {
    id: doc._id.toString(),
    _id: doc._id.toString(),
    name: doc.name,
    avatar: doc.avatar || '',
    specialization: profile.specialization || 'General Physician',
    qualification: profile.qualification || 'MBBS',
    experience: typeof profile.experience === 'number' ? profile.experience : 0,
    consultationFee: typeof profile.consultationFee === 'number' ? profile.consultationFee : 500,
    availableDays: Array.isArray(profile.availableDays) && profile.availableDays.length > 0
      ? profile.availableDays
      : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
    availableTimeSlots: Array.isArray(profile.availableTimeSlots) && profile.availableTimeSlots.length > 0
      ? profile.availableTimeSlots
      : ['09:00 AM', '10:00 AM', '11:00 AM', '02:00 PM', '03:00 PM', '04:00 PM']
  };
};

// GET /api/doctors
const getDoctors = async (req, res, next) => {
  try {
    const { specialization, search } = req.query;
    const query = { role: 'doctor' };

    if (typeof specialization === 'string' && specialization.trim()) {
      query['doctorProfile.specialization'] = {
        $regex: specialization.trim(),
        $options: 'i'
      };
    }

    if (typeof search === 'string' && search.trim()) {
      const regex = { $regex: search.trim(), $options: 'i' };
      query.$or = [
        { name: regex },
        { 'doctorProfile.specialization': regex },
        { 'doctorProfile.qualification': regex }
      ];
    }

    const doctors = await User.find(query)
      .select('name avatar doctorProfile')
      .sort({ name: 1 })
      .lean();

    return res.status(200).json({
      success: true,
      count: doctors.length,
      doctors: doctors.map(formatDoctor)
    });
  } catch (error) {
    next(error);
  }
};

// GET /api/doctors/:id
const getDoctorById = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: 'Invalid doctor ID' });
    }

    const doctor = await User.findOne({ _id: id, role: 'doctor' })
      .select('name avatar doctorProfile')
      .lean();

    if (!doctor) {
      return res.status(404).json({ message: 'Doctor not found' });
    }

    return res.status(200).json({
      success: true,
      doctor: formatDoctor(doctor)
    });
  } catch (error) {
    next(error);
  }
};

// PUT / PATCH /api/doctors/profile
const updateDoctorProfile = async (req, res, next) => {
  try {
    const {
      specialization,
      qualification,
      experience,
      consultationFee,
      availableDays,
      availableTimeSlots
    } = req.body;

    const doctor = await User.findById(req.user._id).select('-password');
    if (!doctor || doctor.role !== 'doctor') {
      return res.status(403).json({ message: 'Only doctors can update doctor profiles' });
    }

    const currentProfile = doctor.doctorProfile ? doctor.doctorProfile.toObject() : {};
    const updatedProfile = { ...currentProfile };

    if (specialization !== undefined) {
      if (typeof specialization !== 'string' || !specialization.trim()) {
        return res.status(400).json({ message: 'Specialization must be a non-empty string' });
      }
      updatedProfile.specialization = specialization.trim();
    }

    if (qualification !== undefined) {
      if (typeof qualification !== 'string' || !qualification.trim()) {
        return res.status(400).json({ message: 'Qualification must be a non-empty string' });
      }
      updatedProfile.qualification = qualification.trim();
    }

    if (experience !== undefined) {
      const expNum = Number(experience);
      if (Number.isNaN(expNum) || expNum < 0 || expNum > 80) {
        return res.status(400).json({ message: 'Experience must be a valid number between 0 and 80' });
      }
      updatedProfile.experience = expNum;
    }

    if (consultationFee !== undefined) {
      const feeNum = Number(consultationFee);
      if (Number.isNaN(feeNum) || feeNum < 0) {
        return res.status(400).json({ message: 'Consultation fee must be a non-negative number' });
      }
      updatedProfile.consultationFee = feeNum;
    }

    if (availableDays !== undefined) {
      if (!Array.isArray(availableDays) || availableDays.length === 0) {
        return res.status(400).json({ message: 'Available days must be a non-empty array' });
      }
      const cleanedDays = availableDays
        .map((d) => (typeof d === 'string' ? d.trim() : ''))
        .filter((d) => VALID_DAYS.includes(d));

      if (cleanedDays.length === 0) {
        return res.status(400).json({ message: 'Please provide valid day names (e.g. Monday)' });
      }
      updatedProfile.availableDays = [...new Set(cleanedDays)];
    }

    if (availableTimeSlots !== undefined) {
      if (!Array.isArray(availableTimeSlots) || availableTimeSlots.length === 0) {
        return res.status(400).json({ message: 'Available time slots must be a non-empty array' });
      }
      const cleanedSlots = availableTimeSlots
        .map((s) => (typeof s === 'string' ? s.trim() : ''))
        .filter(Boolean);

      if (cleanedSlots.length === 0) {
        return res.status(400).json({ message: 'Please provide at least one valid time slot' });
      }
      updatedProfile.availableTimeSlots = [...new Set(cleanedSlots)];
    }

    doctor.doctorProfile = updatedProfile;
    await doctor.save();

    return res.status(200).json({
      success: true,
      message: 'Doctor profile updated successfully',
      user: {
        id: doctor._id.toString(),
        name: doctor.name,
        email: doctor.email,
        mobile: doctor.mobile,
        role: doctor.role,
        avatar: doctor.avatar,
        doctorProfile: doctor.doctorProfile
      },
      doctor: formatDoctor(doctor)
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getDoctors,
  getDoctorById,
  updateDoctorProfile
};

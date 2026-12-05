
const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true
    },

    mobile: {
      type: String,
      required: true,
      trim: true,
      match: [/^[6-9]\d{9}$/, 'Invalid mobile number']
    },

    password: {
      type: String,
      required: true,
      select: false
    },

    role: {
      type: String,
      enum: ['patient', 'doctor'],
      default: 'patient'
    },
     avatar: {
    type: String,
    default: ''
  },

    doctorVerificationStatus: {
      type: String,
      enum: ['not_applicable', 'pending', 'approved', 'rejected'],
      default: 'not_applicable'
    },

    doctorProfile: {
      specialization: {
        type: String,
        trim: true,
        default: 'General Physician'
      },
      qualification: {
        type: String,
        trim: true,
        default: 'MBBS'
      },
      experience: {
        type: Number,
        min: 0,
        default: 0
      },
      consultationFee: {
        type: Number,
        min: 0,
        default: 500
      },
      availableDays: {
        type: [String],
        default: [
          'Monday',
          'Tuesday',
          'Wednesday',
          'Thursday',
          'Friday',
          'Saturday',
          'Sunday'
        ]
      },
      availableTimeSlots: {
        type: [String],
        default: [
          '09:00 AM',
          '10:00 AM',
          '11:00 AM',
          '02:00 PM',
          '03:00 PM',
          '04:00 PM'
        ]
      }
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model('User', userSchema);

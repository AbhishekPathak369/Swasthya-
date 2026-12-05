const crypto = require('crypto');
const axios = require('axios');
const mongoose = require('mongoose');
const Appointment = require('../models/Appointment');

const getRazorpayCreds = () => {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim();
  return {
    keyId,
    keySecret,
    enabled: Boolean(keyId && keySecret)
  };
};

// GET /api/payments/config
const getPaymentConfig = async (req, res) => {
  const { enabled, keyId } = getRazorpayCreds();
  return res.status(200).json({
    success: true,
    enabled,
    keyId: enabled ? keyId : null
  });
};

// POST /api/payments/create-order (Patient only)
const createPaymentOrder = async (req, res, next) => {
  try {
    const { enabled, keyId, keySecret } = getRazorpayCreds();
    if (!enabled) {
      return res.status(503).json({
        enabled: false,
        message: 'Razorpay payment is disabled because test credentials are not configured.'
      });
    }

    const { appointmentId } = req.body;
    if (!appointmentId || !mongoose.Types.ObjectId.isValid(appointmentId)) {
      return res.status(400).json({ message: 'Valid appointmentId is required' });
    }

    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) {
      return res.status(404).json({ message: 'Appointment not found' });
    }

    if (appointment.patient.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Access denied' });
    }

    if (['cancelled', 'rejected'].includes(appointment.status)) {
      return res.status(400).json({
        message: 'Cannot pay for a cancelled or rejected appointment'
      });
    }

    if (appointment.paymentStatus === 'paid') {
      return res.status(400).json({
        message: 'Appointment is already paid'
      });
    }

    // Always compute amount on backend from stored consultationFee
    const amountInPaise = Math.round((appointment.consultationFee || 0) * 100);
    if (amountInPaise <= 0) {
      return res.status(400).json({
        message: 'No payment required for zero consultation fee'
      });
    }

    const authHeader = Buffer.from(`${keyId}:${keySecret}`).toString('base64');
    const orderResponse = await axios.post(
      'https://api.razorpay.com/v1/orders',
      {
        amount: amountInPaise,
        currency: 'INR',
        receipt: `appt_${appointment._id.toString().slice(-12)}`,
        notes: {
          appointmentId: appointment._id.toString(),
          patientId: req.user._id.toString()
        }
      },
      {
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/json'
        },
        timeout: 10000
      }
    );

    const order = orderResponse.data;
    appointment.razorpayOrderId = order.id;
    await appointment.save();

    return res.status(200).json({
      success: true,
      keyId,
      order: {
        id: order.id,
        amount: order.amount,
        currency: order.currency,
        receipt: order.receipt
      }
    });
  } catch (error) {
    if (error.response?.data?.error?.description) {
      return res.status(error.response.status || 502).json({
        message: `Razorpay order creation failed: ${error.response.data.error.description}`
      });
    }
    next(error);
  }
};

// POST /api/payments/verify (Patient only)
const verifyPayment = async (req, res, next) => {
  try {
    const { enabled, keySecret } = getRazorpayCreds();
    if (!enabled) {
      return res.status(503).json({
        enabled: false,
        message: 'Razorpay payment is disabled because test credentials are not configured.'
      });
    }

    const {
      appointmentId,
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature
    } = req.body;

    if (
      !appointmentId ||
      !mongoose.Types.ObjectId.isValid(appointmentId) ||
      !razorpay_order_id ||
      !razorpay_payment_id ||
      !razorpay_signature
    ) {
      return res.status(400).json({ message: 'Missing required payment verification fields' });
    }

    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) {
      return res.status(404).json({ message: 'Appointment not found' });
    }

    if (appointment.patient.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Access denied' });
    }

    if (appointment.razorpayOrderId !== razorpay_order_id) {
      return res.status(400).json({ message: 'Order ID mismatch for this appointment' });
    }

    const expectedSignature = crypto
      .createHmac('sha256', keySecret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    const sigBuf = Buffer.from(String(razorpay_signature), 'utf8');
    const expectedBuf = Buffer.from(expectedSignature, 'utf8');

    const isValid =
      sigBuf.length === expectedBuf.length &&
      crypto.timingSafeEqual(sigBuf, expectedBuf);

    if (!isValid) {
      appointment.paymentStatus = 'failed';
      await appointment.save();
      return res.status(400).json({
        success: false,
        message: 'Payment signature verification failed'
      });
    }

    appointment.paymentStatus = 'paid';
    appointment.razorpayPaymentId = razorpay_payment_id;
    appointment.razorpaySignature = razorpay_signature;
    await appointment.save();

    return res.status(200).json({
      success: true,
      message: 'Payment verified successfully',
      appointmentId: appointment._id.toString(),
      paymentStatus: appointment.paymentStatus
    });
  } catch (error) {
    next(error);
  }
};

// POST /api/payments/fail (Patient only)
const markPaymentFailed = async (req, res, next) => {
  try {
    const { appointmentId } = req.body;
    if (!appointmentId || !mongoose.Types.ObjectId.isValid(appointmentId)) {
      return res.status(400).json({ message: 'Valid appointmentId is required' });
    }

    const appointment = await Appointment.findById(appointmentId);
    if (!appointment) {
      return res.status(404).json({ message: 'Appointment not found' });
    }

    if (appointment.patient.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: 'Access denied' });
    }

    if (appointment.paymentStatus !== 'paid') {
      appointment.paymentStatus = 'failed';
      await appointment.save();
    }

    return res.status(200).json({
      success: true,
      paymentStatus: appointment.paymentStatus
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getPaymentConfig,
  createPaymentOrder,
  verifyPayment,
  markPaymentFailed
};

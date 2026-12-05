
import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

// Create a reusable Axios instance
export const api = axios.create({
  baseURL: `${API_URL}/api`,
});

// Automatically attach JWT token to protected requests
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// ===================================
// ML PREDICTION (Existing functionality)
// ===================================

export const predictDisease = async (symptoms) => {
  try {
    const response = await api.post('/predict', {
      symptoms,
    });

    return response.data.data;
  } catch (error) {
    const message =
      error.response?.data?.message || error.message;

    throw new Error(message);
  }
};

// ===================================
// AUTHENTICATION (Existing functionality)
// ===================================

export const registerUser = async (userData) => {
  const response = await api.post('/auth/register', userData);

  return response.data;
};

export const loginUser = async (credentials) => {
  const response = await api.post('/auth/login', credentials);

  return response.data;
};

export const getCurrentUser = async (token) => {
  const config = token
    ? { headers: { Authorization: `Bearer ${token}` } }
    : undefined;
  const response = await api.get('/auth/me', config);

  return response.data;
};

// ===================================
// DOCTORS
// ===================================

export const getDoctors = async (params = {}) => {
  const response = await api.get('/doctors', { params });
  return response.data;
};

export const getDoctorById = async (id) => {
  const response = await api.get(`/doctors/${id}`);
  return response.data;
};

export const updateDoctorProfile = async (profileData) => {
  const response = await api.put('/doctors/profile', profileData);
  return response.data;
};

// ===================================
// APPOINTMENTS
// ===================================

export const createAppointment = async (appointmentData) => {
  const response = await api.post('/appointments', appointmentData);
  return response.data;
};

export const getPatientAppointments = async () => {
  const response = await api.get('/appointments/patient');
  return response.data;
};

export const getDoctorAppointments = async () => {
  const response = await api.get('/appointments/doctor');
  return response.data;
};

export const updateAppointmentStatus = async (id, status) => {
  const response = await api.patch(`/appointments/${id}/status`, { status });
  return response.data;
};

export const cancelAppointment = async (id) => {
  const response = await api.patch(`/appointments/${id}/cancel`);
  return response.data;
};

export const getAppointmentStats = async () => {
  const response = await api.get('/appointments/stats');
  return response.data;
};

// ===================================
// PAYMENTS (Razorpay Test Mode)
// ===================================

export const getPaymentConfig = async () => {
  const response = await api.get('/payments/config');
  return response.data;
};

export const createPaymentOrder = async (appointmentId) => {
  const response = await api.post('/payments/create-order', { appointmentId });
  return response.data;
};

export const verifyPayment = async (paymentData) => {
  const response = await api.post('/payments/verify', paymentData);
  return response.data;
};

export const markPaymentFailed = async (appointmentId) => {
  const response = await api.post('/payments/fail', { appointmentId });
  return response.data;
};


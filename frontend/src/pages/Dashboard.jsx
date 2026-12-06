import React, { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getCurrentUser,
  getDoctors,
  updateDoctorProfile,
  createAppointment,
  getPatientAppointments,
  getDoctorAppointments,
  updateAppointmentStatus,
  cancelAppointment,
  getPaymentConfig,
  createPaymentOrder,
  verifyPayment,
  markPaymentFailed
} from '../services/api';
import './Dashboard.css';
import {
  Stethoscope as DoctorIcon,
  User as UserIcon,
  LogOut as LogoutIcon,
  BarChart3 as ChartIcon,
  Calendar as CalendarIcon,
  FileText as FileTextIcon
} from 'lucide-react';

const ALL_DAYS = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday'
];

const DEFAULT_SLOTS_TEXT = '09:00 AM, 10:00 AM, 11:00 AM, 02:00 PM, 03:00 PM, 04:00 PM';

const getTodayLocalString = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const loadRazorpayScript = () =>
  new Promise((resolve) => {
    if (window.Razorpay) {
      resolve(true);
      return;
    }
    const existing = document.querySelector(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(true), { once: true });
      existing.addEventListener('error', () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.onload = () => resolve(true);
    script.onerror = () => {
      script.remove();
      resolve(false);
    };
    document.body.appendChild(script);
  });

const Dashboard = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState(null);
  const [appointments, setAppointments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [reports] = useState([]);
  const [activeTab, setActiveTab] = useState('overview');
  const [appointmentFilter, setAppointmentFilter] = useState('all');
  const [showAppointmentModal, setShowAppointmentModal] = useState(false);
  const [selectedAppointment, setSelectedAppointment] = useState(null);

  const [pageLoading, setPageLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [actionBusyId, setActionBusyId] = useState(null);
  const [banner, setBanner] = useState({ type: '', message: '' });
  const [modalError, setModalError] = useState('');
  const [paymentEnabled, setPaymentEnabled] = useState(false);

  const [appointmentForm, setAppointmentForm] = useState({
    doctorId: '',
    date: getTodayLocalString(),
    timeSlot: '',
    notes: ''
  });

  const [doctorProfileForm, setDoctorProfileForm] = useState({
    specialization: 'General Physician',
    qualification: 'MBBS',
    experience: 0,
    consultationFee: 500,
    availableDays: ALL_DAYS,
    availableTimeSlotsText: DEFAULT_SLOTS_TEXT
  });

  const showBanner = (type, message) => {
    setBanner({ type, message });
  };

  const loadDashboardData = useCallback(async () => {
    const token = localStorage.getItem('token');
    if (!token) {
      navigate('/login', { replace: true });
      return;
    }

    try {
      const meData = await getCurrentUser(token);
      const currentUser = meData?.user;
      if (!currentUser) {
        navigate('/login', { replace: true });
        return;
      }

      setUser(currentUser);
      localStorage.setItem('user', JSON.stringify(currentUser));

      if (currentUser.role === 'doctor') {
        const dp = currentUser.doctorProfile || {};
        setDoctorProfileForm({
          specialization: dp.specialization || 'General Physician',
          qualification: dp.qualification || 'MBBS',
          experience: typeof dp.experience === 'number' ? dp.experience : 0,
          consultationFee: typeof dp.consultationFee === 'number' ? dp.consultationFee : 500,
          availableDays:
            Array.isArray(dp.availableDays) && dp.availableDays.length > 0
              ? dp.availableDays
              : ALL_DAYS,
          availableTimeSlotsText:
            Array.isArray(dp.availableTimeSlots) && dp.availableTimeSlots.length > 0
              ? dp.availableTimeSlots.join(', ')
              : DEFAULT_SLOTS_TEXT
        });

        const apptRes = await getDoctorAppointments();
        setAppointments(apptRes.appointments || []);
      } else {
        const [apptRes, docsRes, payRes] = await Promise.all([
          getPatientAppointments(),
          getDoctors(),
          getPaymentConfig().catch(() => ({ enabled: false }))
        ]);

        setAppointments(apptRes.appointments || []);
        const docList = docsRes.doctors || [];
        setDoctors(docList);
        setPaymentEnabled(Boolean(payRes?.enabled));

        if (docList.length > 0) {
          setAppointmentForm((prev) => ({
            ...prev,
            doctorId: prev.doctorId || docList[0].id,
            timeSlot: prev.timeSlot || docList[0].availableTimeSlots?.[0] || ''
          }));
        }
      }
    } catch (err) {
      if (err.response?.status === 401) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        navigate('/login', { replace: true });
      } else {
        showBanner(
          'error',
          err.response?.data?.message || 'Unable to load dashboard data. Please try again.'
        );
      }
    } finally {
      setPageLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    loadDashboardData();
  }, [loadDashboardData]);

  // Close modal with Escape key
  useEffect(() => {
    if (!showAppointmentModal && !selectedAppointment) return;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setShowAppointmentModal(false);
        setSelectedAppointment(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showAppointmentModal, selectedAppointment]);

  const selectedDoctor = doctors.find((d) => d.id === appointmentForm.doctorId) || null;

  const openBookingModal = (doctor = null) => {
    setModalError('');
    const targetDoc = doctor || selectedDoctor || doctors[0] || null;
    setAppointmentForm({
      doctorId: targetDoc?.id || '',
      date: getTodayLocalString(),
      timeSlot: targetDoc?.availableTimeSlots?.[0] || '',
      notes: ''
    });
    setShowAppointmentModal(true);
  };

  const resetForm = () => {
    const firstDoc = doctors[0] || null;
    setAppointmentForm({
      doctorId: firstDoc?.id || '',
      date: getTodayLocalString(),
      timeSlot: firstDoc?.availableTimeSlots?.[0] || '',
      notes: ''
    });
    setModalError('');
  };

  const handleAppointmentChange = (e) => {
    const { name, value } = e.target;
    if (name === 'doctorId') {
      const nextDoc = doctors.find((d) => d.id === value);
      setAppointmentForm((prev) => ({
        ...prev,
        doctorId: value,
        timeSlot: nextDoc?.availableTimeSlots?.[0] || ''
      }));
    } else {
      setAppointmentForm((prev) => ({ ...prev, [name]: value }));
    }
    setModalError('');
  };

  const handleAddAppointment = async (e) => {
    e.preventDefault();
    const shouldPayNow =
      e.nativeEvent?.submitter?.dataset?.payNow === 'true';

    if (!appointmentForm.doctorId) {
      setModalError('Please select a doctor.');
      return;
    }
    if (!appointmentForm.date || !appointmentForm.timeSlot) {
      setModalError('Please select a date and time slot.');
      return;
    }

    setSubmitting(true);
    setModalError('');

    try {
      const res = await createAppointment({
        doctorId: appointmentForm.doctorId,
        date: appointmentForm.date,
        timeSlot: appointmentForm.timeSlot,
        notes: appointmentForm.notes
      });

      if (res?.appointment) {
        setAppointments((prev) => [res.appointment, ...prev]);
        setShowAppointmentModal(false);
        resetForm();

        if (shouldPayNow && paymentEnabled && res.appointment.consultationFee > 0) {
          showBanner('success', 'Appointment booked! Opening Razorpay Checkout...');
          await handlePayAppointment(res.appointment);
        } else {
          showBanner('success', 'Appointment booked successfully!');
        }
      }
    } catch (err) {
      setModalError(
        err.response?.data?.message || 'Could not book appointment. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDoctorStatusChange = async (appointmentId, nextStatus) => {
    setActionBusyId(appointmentId);
    try {
      const res = await updateAppointmentStatus(appointmentId, nextStatus);
      if (res?.appointment) {
        setAppointments((prev) =>
          prev.map((a) => (a.id === appointmentId ? res.appointment : a))
        );
        showBanner('success', `Appointment marked as ${nextStatus}.`);
      }
    } catch (err) {
      showBanner(
        'error',
        err.response?.data?.message || 'Failed to update appointment status.'
      );
    } finally {
      setActionBusyId(null);
    }
  };

  const handleCancelAppointment = async (appointmentId) => {
    setActionBusyId(appointmentId);
    try {
      const res = await cancelAppointment(appointmentId);
      if (res?.appointment) {
        setAppointments((prev) =>
          prev.map((a) => (a.id === appointmentId ? res.appointment : a))
        );
        showBanner('success', 'Appointment cancelled.');
      }
    } catch (err) {
      showBanner(
        'error',
        err.response?.data?.message || 'Failed to cancel appointment.'
      );
    } finally {
      setActionBusyId(null);
    }
  };

  const handlePayAppointment = async (appointment) => {
    setActionBusyId(appointment.id);
    try {
      const loaded = await loadRazorpayScript();
      if (!loaded) {
        showBanner('error', 'Failed to load Razorpay Checkout SDK.');
        setActionBusyId(null);
        return;
      }

      const orderData = await createPaymentOrder(appointment.id);
      const options = {
        key: orderData.keyId,
        amount: orderData.order.amount,
        currency: orderData.order.currency,
        name: 'Swasthya+',
        description: `Consultation with Dr. ${appointment.doctor?.name || 'Doctor'}`,
        order_id: orderData.order.id,
        prefill: {
          name: user?.name || '',
          email: user?.email || '',
          contact: user?.mobile || ''
        },
        handler: async (response) => {
          try {
            const verifyRes = await verifyPayment({
              appointmentId: appointment.id,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature
            });
            if (verifyRes?.success) {
              setAppointments((prev) =>
                prev.map((a) =>
                  a.id === appointment.id ? { ...a, paymentStatus: 'paid' } : a
                )
              );
              showBanner('success', 'Payment verified successfully!');
            }
          } catch (verifyErr) {
            showBanner(
              'error',
              verifyErr.response?.data?.message || 'Payment verification failed.'
            );
          } finally {
            setActionBusyId(null);
          }
        },
        modal: {
          ondismiss: () => {
            setActionBusyId(null);
          }
        }
      };

      const rzp = new window.Razorpay(options);
      rzp.on('payment.failed', async () => {
        await markPaymentFailed(appointment.id).catch(() => {});
        setAppointments((prev) =>
          prev.map((a) =>
            a.id === appointment.id ? { ...a, paymentStatus: 'failed' } : a
          )
        );
        showBanner('error', 'Payment failed. You can retry anytime.');
        setActionBusyId(null);
      });
      rzp.open();
    } catch (err) {
      showBanner(
        'error',
        err.response?.data?.message || 'Unable to initiate payment.'
      );
      setActionBusyId(null);
    }
  };

  const toggleDay = (day) => {
    setDoctorProfileForm((prev) => {
      const exists = prev.availableDays.includes(day);
      const next = exists
        ? prev.availableDays.filter((d) => d !== day)
        : [...prev.availableDays, day];
      return { ...prev, availableDays: next };
    });
  };

  const handleSaveDoctorProfile = async (e) => {
    e.preventDefault();
    const slots = doctorProfileForm.availableTimeSlotsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    if (slots.length === 0) {
      showBanner('error', 'Please enter at least one available time slot.');
      return;
    }
    if (doctorProfileForm.availableDays.length === 0) {
      showBanner('error', 'Please select at least one available day.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await updateDoctorProfile({
        specialization: doctorProfileForm.specialization,
        qualification: doctorProfileForm.qualification,
        experience: Number(doctorProfileForm.experience),
        consultationFee: Number(doctorProfileForm.consultationFee),
        availableDays: doctorProfileForm.availableDays,
        availableTimeSlots: slots
      });

      if (res?.user) {
        setUser(res.user);
        localStorage.setItem('user', JSON.stringify(res.user));
      }
      showBanner('success', 'Doctor profile updated successfully!');
    } catch (err) {
      showBanner(
        'error',
        err.response?.data?.message || 'Failed to update doctor profile.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/');
  };

  const getInitials = (name) => {
    if (!name || typeof name !== 'string') return 'U';
    return name
      .trim()
      .split(/\s+/)
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  if (pageLoading) {
    return (
      <div className="dashboard-page">
        <div className="container">
          <div className="dash-card">
            <p className="empty-state">Loading dashboard...</p>
          </div>
        </div>
      </div>
    );
  }

  if (!user) return null;

  const isDoctor = user.role === 'doctor';

  const upcomingCount = appointments.filter((a) =>
    ['pending', 'accepted'].includes(a.status)
  ).length;
  const completedCount = appointments.filter(
    (a) => a.status === 'completed'
  ).length;

  const doctorStats = [
    { label: 'Total Appointments', value: appointments.length, icon: '📅', color: '#2563eb' },
    {
      label: 'Total Patients',
      value: new Set(appointments.map((a) => a.patient?.id || a.patient)).size,
      icon: '👥',
      color: '#7c3aed'
    },
    {
      label: 'Earnings',
      value: `₹${appointments
        .filter((a) => ['accepted', 'completed'].includes(a.status))
        .reduce((s, a) => s + (a.consultationFee || 0), 0)}`,
      icon: '💰',
      color: '#22c55e'
    },
    { label: 'Upcoming', value: upcomingCount, icon: '⏰', color: '#f59e0b' }
  ];

  const patientStats = [
    { label: 'My Appointments', value: appointments.length, icon: '📅', color: '#2563eb' },
    {
      label: 'Doctors Consulted',
      value: new Set(
        appointments
          .filter((a) => !['rejected', 'cancelled'].includes(a.status))
          .map((a) => a.doctor?.id || a.doctor)
      ).size,
      icon: '👨‍⚕️',
      color: '#7c3aed'
    },
    { label: 'Upcoming', value: upcomingCount, icon: '⏰', color: '#f59e0b' },
    { label: 'Completed', value: completedCount, icon: '✅', color: '#22c55e' }
  ];

  const stats = isDoctor ? doctorStats : patientStats;

  const filteredAppointments = appointments.filter((a) => {
    if (appointmentFilter === 'upcoming') {
      return ['pending', 'accepted'].includes(a.status);
    }
    if (appointmentFilter === 'history') {
      return ['completed', 'rejected', 'cancelled'].includes(a.status);
    }
    return true;
  });

  return (
    <div className="dashboard-page">
      <div className="container">
        {/* ===== Dashboard Header ===== */}
        <div className={`dash-hero ${isDoctor ? 'doctor-hero' : 'patient-hero'}`}>
          <div className="dash-hero-content">
            <div className="dash-avatar">
              {user.avatar ? (
                <img src={user.avatar} alt={user.name} />
              ) : (
                <span>{getInitials(user.name)}</span>
              )}
            </div>
            <div className="dash-hero-text">
              <span className="dash-role-badge">
                {isDoctor ? <><DoctorIcon /> Doctor</> : <><UserIcon /> Patient</>}
              </span>
              <h1>Welcome back, {user.name.split(' ')[0]}</h1>
              <p>
                {isDoctor
                  ? 'Manage your patients, appointments, and professional profile — all in one place.'
                  : 'Browse doctors, book appointments, and track your health journey here.'}
              </p>
            </div>
          </div>
          <div className="dash-hero-actions">
            {isDoctor ? (
              <button
                className="btn-add-appointment"
                onClick={() => setActiveTab('doctor-profile')}
              >
                🩺 Edit Doctor Profile
              </button>
            ) : (
              <button
                className="btn-add-appointment"
                onClick={() => openBookingModal()}
              >
                ➕ Book Appointment
              </button>
            )}
            <button className="btn-logout-dash" onClick={handleLogout}>
              <LogoutIcon /> Logout
            </button>
          </div>
          <div className="dash-hero-ornament"></div>
        </div>

        {banner.message && (
          <div className={`dash-banner ${banner.type}`} role="alert">
            <span>{banner.message}</span>
            <button
              type="button"
              className="dash-banner-close"
              onClick={() => setBanner({ type: '', message: '' })}
            >
              ✕
            </button>
          </div>
        )}

        {/* ===== Stats Cards ===== */}
        <div className="dash-stats-grid">
          {stats.map((s, i) => {
            const IconComponent = s.icon;
            return (
              <div className="dash-stat-card" key={i}>
                <div className="stat-icon-box" style={{ background: s.bg, color: s.color }}>
                  <IconComponent />
                </div>
                <div>
                  <span className="stat-val">{s.value}</span>
                  <span className="stat-lbl">{s.label}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* ===== Tabs ===== */}
        <div className="dash-tabs">
          <button
            className={`dash-tab ${activeTab === 'overview' ? 'active' : ''}`}
            onClick={() => setActiveTab('overview')}
          >
            <ChartIcon /> Overview
          </button>
          {!isDoctor && (
            <button
              className={`dash-tab ${activeTab === 'doctors' ? 'active' : ''}`}
              onClick={() => setActiveTab('doctors')}
            >
              👨‍⚕️ Doctors
            </button>
          )}
          <button
            className={`dash-tab ${activeTab === 'appointments' ? 'active' : ''}`}
            onClick={() => setActiveTab('appointments')}
          >
            <CalendarIcon /> Appointments
          </button>
          {isDoctor && (
            <button
              className={`dash-tab ${activeTab === 'doctor-profile' ? 'active' : ''}`}
              onClick={() => setActiveTab('doctor-profile')}
            >
              🩺 Doctor Profile
            </button>
          )}
          <button
            className={`dash-tab ${activeTab === 'reports' ? 'active' : ''}`}
            onClick={() => setActiveTab('reports')}
          >
            <FileTextIcon size={16} /> Reports
          </button>
        </div>

        {/* ===== Tab Content ===== */}
        <div className="dash-content">
          {activeTab === 'overview' && (
            <div className="dash-overview">
              <div className="dash-card">
                <div className="dash-card-header">
                  <h3>Recent Appointments</h3>
                  <button className="link-btn" onClick={() => setActiveTab('appointments')}>
                    View All →
                  </button>
                </div>
                {appointments.length === 0 ? (
                  <p className="empty-state">
                    {isDoctor
                      ? 'No appointment requests yet.'
                      : 'No appointments booked yet.'}
                  </p>
                ) : (
                  <div className="mini-list">
                    {appointments.slice(0, 4).map((a) => (
                      <div className="mini-item" key={a.id}>
                        <div className="mini-item-icon">
                          <CalendarIcon />
                        </div>
                        <div className="mini-item-body">
                          <strong>
                            {isDoctor
                              ? a.patient?.name || 'Patient'
                              : `Dr. ${a.doctor?.name || 'Doctor'}`}
                          </strong>
                          <span>
                            {a.date} • {a.timeSlot} • ₹{a.consultationFee}
                          </span>
                        </div>
                        <span className={`status-pill ${a.status}`}>
                          {a.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="dash-card">
                <div className="dash-card-header">
                  <h3>
                    {isDoctor ? '🩺 Professional Summary' : '👨‍⚕️ Available Doctors'}
                  </h3>
                  <button
                    className="link-btn"
                    onClick={() =>
                      setActiveTab(isDoctor ? 'doctor-profile' : 'doctors')
                    }
                  >
                    {isDoctor ? 'Edit Profile →' : 'Browse All →'}
                  </button>
                </div>
                {isDoctor ? (
                  <div className="mini-list">
                    <div className="mini-item">
                      <div className="mini-item-icon">🎓</div>
                      <div className="mini-item-body">
                        <strong>{doctorProfileForm.specialization}</strong>
                        <span>
                          {doctorProfileForm.qualification} • {doctorProfileForm.experience} yrs exp
                        </span>
                      </div>
                      <span className="status-pill completed">
                        ₹{doctorProfileForm.consultationFee}
                      </span>
                    </div>
                    <div className="mini-item">
                      <div className="mini-item-icon">🗓️</div>
                      <div className="mini-item-body">
                        <strong>Available Days</strong>
                        <span>{doctorProfileForm.availableDays.join(', ')}</span>
                      </div>
                    </div>
                  </div>
                ) : doctors.length === 0 ? (
                  <p className="empty-state">No doctors registered yet.</p>
                ) : (
                  <div className="mini-list">
                    {doctors.slice(0, 3).map((doc) => (
                      <div className="mini-item" key={doc.id}>
                        <div className="mini-item-icon">👨‍⚕️</div>
                        <div className="mini-item-body">
                          <strong>Dr. {doc.name}</strong>
                          <span>
                            {doc.specialization} • ₹{doc.consultationFee}
                          </span>
                        </div>
                        <button
                          className="action-btn-sm accept"
                          onClick={() => openBookingModal(doc)}
                        >
                          Book
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {activeTab === 'doctors' && !isDoctor && (
            <div className="dash-card full">
              <div className="dash-card-header">
                <h3>👨‍⚕️ Registered Doctors ({doctors.length})</h3>
                <button
                  className="btn-primary-sm"
                  onClick={() => openBookingModal()}
                  disabled={doctors.length === 0}
                >
                  ➕ Book Appointment
                </button>
              </div>

              {doctors.length === 0 ? (
                <p className="empty-state">
                  No doctors are currently registered. Check back soon!
                </p>
              ) : (
                <div className="doctors-grid">
                  {doctors.map((doc) => (
                    <div className="doctor-card" key={doc.id}>
                      <div className="doctor-card-top">
                        <div className="doctor-card-avatar">
                          {doc.avatar ? (
                            <img src={doc.avatar} alt={doc.name} />
                          ) : (
                            <span>{getInitials(doc.name)}</span>
                          )}
                        </div>
                        <div className="doctor-card-meta">
                          <h4>Dr. {doc.name}</h4>
                          <span>{doc.specialization}</span>
                        </div>
                      </div>
                      <div className="doctor-card-details">
                        <div>🎓 {doc.qualification}</div>
                        <div>💼 {doc.experience} years experience</div>
                        <div>💰 Consultation Fee: <strong>₹{doc.consultationFee}</strong></div>
                        <div>🗓️ Days: {doc.availableDays.join(', ')}</div>
                        <div>⏰ Slots: {doc.availableTimeSlots.join(', ')}</div>
                      </div>
                      <button
                        className="btn-primary-sm"
                        onClick={() => openBookingModal(doc)}
                      >
                        Book Appointment
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'appointments' && (
            <div className="dash-card full">
              <div className="dash-card-header">
                <h3>
                  {isDoctor ? 'Patient Appointment Requests' : 'My Appointments'}
                </h3>
                <div className="filter-pills">
                  <button
                    className={`filter-pill ${appointmentFilter === 'all' ? 'active' : ''}`}
                    onClick={() => setAppointmentFilter('all')}
                  >
                    All ({appointments.length})
                  </button>
                  <button
                    className={`filter-pill ${appointmentFilter === 'upcoming' ? 'active' : ''}`}
                    onClick={() => setAppointmentFilter('upcoming')}
                  >
                    Upcoming ({upcomingCount})
                  </button>
                  <button
                    className={`filter-pill ${appointmentFilter === 'history' ? 'active' : ''}`}
                    onClick={() => setAppointmentFilter('history')}
                  >
                    Previous ({appointments.length - upcomingCount})
                  </button>
                  {!isDoctor && (
                    <button
                      className="btn-primary-sm"
                      onClick={() => openBookingModal()}
                    >
                      ➕ Book Appointment
                    </button>
                  )}
                </div>
              </div>

              {filteredAppointments.length === 0 ? (
                <p className="empty-state">
                  {isDoctor
                    ? 'No appointments in this category.'
                    : 'No appointments found. Click "Book Appointment" to schedule one.'}
                </p>
              ) : (
                <div className="table-wrapper">
                  <table className="dash-table">
                    <thead>
                      <tr>
                        <th>{isDoctor ? 'Patient' : 'Doctor'}</th>
                        <th>{isDoctor ? 'Contact' : 'Specialization'}</th>
                        <th>Date & Time</th>
                        <th>Fee</th>
                        <th>Status</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAppointments.map((a) => {
                        const busy = actionBusyId === a.id;
                        const counterpartyName = isDoctor
                          ? a.patient?.name || 'Patient'
                          : `Dr. ${a.doctor?.name || 'Doctor'}`;

                        return (
                          <tr key={a.id}>
                            <td>
                              <div className="table-user">
                                <span className="table-avatar">
                                  {getInitials(counterpartyName)}
                                </span>
                                <span>{counterpartyName}</span>
                              </div>
                            </td>
                            <td>
                              {isDoctor ? (
                                <>
                                  <div>{a.patient?.mobile || 'N/A'}</div>
                                  <small>{a.patient?.email || ''}</small>
                                </>
                              ) : (
                                <>
                                  <div>{a.doctor?.specialization || 'General Physician'}</div>
                                  <small>{a.doctor?.qualification || 'MBBS'}</small>
                                </>
                              )}
                            </td>
                            <td>
                              {a.date}
                              <br />
                              <small>{a.timeSlot}</small>
                            </td>
                            <td>
                              <strong>₹{a.consultationFee}</strong>
                              <br />
                              <span className={`payment-badge ${a.paymentStatus}`}>
                                {a.paymentStatus === 'paid'
                                  ? 'Paid'
                                  : a.paymentStatus === 'failed'
                                  ? 'Payment Failed'
                                  : paymentEnabled
                                  ? 'Payment Pending'
                                  : 'Pay at Clinic'}
                              </span>
                            </td>
                            <td>
                              <span className={`status-pill ${a.status}`}>
                                {a.status}
                              </span>
                            </td>
                            <td>
                              <div className="table-actions">
                                <button
                                  type="button"
                                  className="icon-btn"
                                  title="View Details"
                                  onClick={() => setSelectedAppointment(a)}
                                >
                                  👁️
                                </button>

                                {isDoctor && a.status === 'pending' && (
                                  <>
                                    <button
                                      type="button"
                                      className="action-btn-sm accept"
                                      disabled={busy}
                                      onClick={() => handleDoctorStatusChange(a.id, 'accepted')}
                                    >
                                      Accept
                                    </button>
                                    <button
                                      type="button"
                                      className="action-btn-sm danger"
                                      disabled={busy}
                                      onClick={() => handleDoctorStatusChange(a.id, 'rejected')}
                                    >
                                      Reject
                                    </button>
                                  </>
                                )}

                                {isDoctor && a.status === 'accepted' && (
                                  <button
                                    type="button"
                                    className="action-btn-sm complete"
                                    disabled={busy}
                                    onClick={() => handleDoctorStatusChange(a.id, 'completed')}
                                  >
                                    Complete
                                  </button>
                                )}

                                {!isDoctor &&
                                  paymentEnabled &&
                                  a.paymentStatus !== 'paid' &&
                                  ['pending', 'accepted'].includes(a.status) && (
                                    <button
                                      type="button"
                                      className="action-btn-sm complete"
                                      disabled={busy}
                                      onClick={() => handlePayAppointment(a)}
                                    >
                                      Pay ₹{a.consultationFee}
                                    </button>
                                  )}

                                {!isDoctor &&
                                  ['pending', 'accepted'].includes(a.status) && (
                                    <button
                                      type="button"
                                      className="action-btn-sm danger"
                                      disabled={busy}
                                      onClick={() => handleCancelAppointment(a.id)}
                                    >
                                      Cancel
                                    </button>
                                  )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {activeTab === 'doctor-profile' && isDoctor && (
            <div className="dash-card full">
              <div className="dash-card-header">
                <h3>🩺 Manage Doctor Profile</h3>
              </div>

              <form onSubmit={handleSaveDoctorProfile}>
                <div className="modal-grid">
                  <div className="form-group">
                    <label htmlFor="specialization">Specialization</label>
                    <input
                      id="specialization"
                      type="text"
                      value={doctorProfileForm.specialization}
                      onChange={(e) =>
                        setDoctorProfileForm((prev) => ({
                          ...prev,
                          specialization: e.target.value
                        }))
                      }
                      placeholder="e.g., Cardiologist"
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="qualification">Qualification</label>
                    <input
                      id="qualification"
                      type="text"
                      value={doctorProfileForm.qualification}
                      onChange={(e) =>
                        setDoctorProfileForm((prev) => ({
                          ...prev,
                          qualification: e.target.value
                        }))
                      }
                      placeholder="e.g., MBBS, MD"
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="experience">Experience (Years)</label>
                    <input
                      id="experience"
                      type="number"
                      min="0"
                      max="80"
                      value={doctorProfileForm.experience}
                      onChange={(e) =>
                        setDoctorProfileForm((prev) => ({
                          ...prev,
                          experience: e.target.value
                        }))
                      }
                      required
                    />
                  </div>

                  <div className="form-group">
                    <label htmlFor="consultationFee">Consultation Fee (₹)</label>
                    <input
                      id="consultationFee"
                      type="number"
                      min="0"
                      value={doctorProfileForm.consultationFee}
                      onChange={(e) =>
                        setDoctorProfileForm((prev) => ({
                          ...prev,
                          consultationFee: e.target.value
                        }))
                      }
                      required
                    />
                  </div>
                </div>

                <div className="form-group" style={{ marginBottom: '14px' }}>
                  <label>Available Days</label>
                  <div className="doctor-days-chips">
                    {ALL_DAYS.map((day) => {
                      const active = doctorProfileForm.availableDays.includes(day);
                      return (
                        <button
                          type="button"
                          key={day}
                          className={`day-chip ${active ? 'selected' : ''}`}
                          onClick={() => toggleDay(day)}
                        >
                          {day.slice(0, 3)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="availableTimeSlots">
                    Available Time Slots (comma-separated)
                  </label>
                  <input
                    id="availableTimeSlots"
                    type="text"
                    value={doctorProfileForm.availableTimeSlotsText}
                    onChange={(e) =>
                      setDoctorProfileForm((prev) => ({
                        ...prev,
                        availableTimeSlotsText: e.target.value
                      }))
                    }
                    placeholder="09:00 AM, 10:00 AM, 11:00 AM, 02:00 PM"
                    required
                  />
                </div>

                <div className="modal-actions">
                  <button type="submit" className="btn-save" disabled={submitting}>
                    {submitting ? 'Saving...' : '💾 Save Profile'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {activeTab === 'reports' && (
            <div className="dash-card full">
              <div className="dash-card-header">
                <h3>📄 Medical Reports</h3>
              </div>

              {reports.length === 0 ? (
                <p className="empty-state">
                  No reports uploaded yet. File upload storage is not enabled in this demo.
                </p>
              ) : (
                <div className="reports-grid">
                  {reports.map((r) => (
                    <div className="report-card" key={r.id}>
                      <div className="report-icon"><FileTextIcon size={18} /></div>
                      <div className="report-info">
                        <strong>{r.name}</strong>
                        <span>{r.size} • {r.date}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* ===== Book Appointment Modal (Patient) ===== */}
      {showAppointmentModal && !isDoctor && (
        <div
          className="modal-backdrop"
          onClick={() => setShowAppointmentModal(false)}
        >
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>➕ Book Appointment</h2>
              <button
                className="modal-close"
                onClick={() => setShowAppointmentModal(false)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleAddAppointment} className="modal-form">
              {modalError && (
                <div className="dash-banner error" role="alert">
                  <span>{modalError}</span>
                </div>
              )}

              <div className="modal-grid">
                <div className="form-group">
                  <label>Patient Name</label>
                  <input type="text" value={user.name} readOnly />
                </div>

                <div className="form-group">
                  <label htmlFor="doctorId">Select Doctor</label>
                  <select
                    id="doctorId"
                    name="doctorId"
                    value={appointmentForm.doctorId}
                    onChange={handleAppointmentChange}
                    required
                  >
                    {doctors.length === 0 ? (
                      <option value="">No doctors available</option>
                    ) : (
                      doctors.map((doc) => (
                        <option key={doc.id} value={doc.id}>
                          Dr. {doc.name} ({doc.specialization})
                        </option>
                      ))
                    )}
                  </select>
                </div>

                <div className="form-group">
                  <label>Consultation Fee (₹)</label>
                  <input
                    type="text"
                    value={
                      selectedDoctor ? `₹${selectedDoctor.consultationFee}` : '—'
                    }
                    readOnly
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="appt-date">Date</label>
                  <input
                    id="appt-date"
                    type="date"
                    name="date"
                    min={getTodayLocalString()}
                    value={appointmentForm.date}
                    onChange={handleAppointmentChange}
                    required
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="timeSlot">Available Time Slot</label>
                  <select
                    id="timeSlot"
                    name="timeSlot"
                    value={appointmentForm.timeSlot}
                    onChange={handleAppointmentChange}
                    required
                  >
                    {selectedDoctor?.availableTimeSlots?.length ? (
                      selectedDoctor.availableTimeSlots.map((slot) => (
                        <option key={slot} value={slot}>
                          {slot}
                        </option>
                      ))
                    ) : (
                      <option value="">No slots configured</option>
                    )}
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="notes">Notes (optional)</label>
                  <input
                    id="notes"
                    type="text"
                    name="notes"
                    value={appointmentForm.notes}
                    onChange={handleAppointmentChange}
                    placeholder="Symptoms or reason for visit"
                  />
                </div>
              </div>

              {selectedDoctor && (
                <p style={{ fontSize: '0.82rem', color: '#6a7a8a', marginTop: '4px' }}>
                  Available days: {selectedDoctor.availableDays.join(', ')}
                </p>
              )}

              <div className="modal-actions">
                <button
                  type="button"
                  className="btn-cancel"
                  onClick={() => { setShowAppointmentModal(false); resetForm(); }}
                >
                  Cancel
                </button>
                {paymentEnabled && selectedDoctor?.consultationFee > 0 ? (
                  <>
                    <button
                      type="submit"
                      className="btn-cancel"
                      data-pay-now="false"
                      disabled={submitting || doctors.length === 0}
                    >
                      {submitting ? 'Booking...' : 'Book Only'}
                    </button>
                    <button
                      type="submit"
                      className="btn-save"
                      data-pay-now="true"
                      disabled={submitting || doctors.length === 0}
                    >
                      {submitting
                        ? 'Booking...'
                        : `💳 Book & Pay ₹${selectedDoctor.consultationFee}`}
                    </button>
                  </>
                ) : (
                  <button
                    type="submit"
                    className="btn-save"
                    disabled={submitting || doctors.length === 0}
                  >
                    {submitting ? 'Booking...' : '💾 Confirm Booking'}
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ===== Appointment Detail Modal ===== */}
      {selectedAppointment && (
        <div
          className="modal-backdrop"
          onClick={() => setSelectedAppointment(null)}
        >
          <div className="modal-box" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h2>📅 Appointment Details</h2>
              <button
                className="modal-close"
                onClick={() => setSelectedAppointment(null)}
              >
                ✕
              </button>
            </div>
            <div className="modal-form">
              <div className="mini-list">
                <div className="mini-item">
                  <div className="mini-item-body">
                    <strong>Patient</strong>
                    <span>{selectedAppointment.patient?.name || user.name}</span>
                  </div>
                </div>
                <div className="mini-item">
                  <div className="mini-item-body">
                    <strong>Doctor</strong>
                    <span>
                      Dr. {selectedAppointment.doctor?.name || 'Doctor'} (
                      {selectedAppointment.doctor?.specialization || 'General Physician'})
                    </span>
                  </div>
                </div>
                <div className="mini-item">
                  <div className="mini-item-body">
                    <strong>Date & Time</strong>
                    <span>
                      {selectedAppointment.date} at {selectedAppointment.timeSlot}
                    </span>
                  </div>
                </div>
                <div className="mini-item">
                  <div className="mini-item-body">
                    <strong>Status & Fee</strong>
                    <span>
                      {selectedAppointment.status} • ₹{selectedAppointment.consultationFee} ({selectedAppointment.paymentStatus})
                    </span>
                  </div>
                </div>
                {selectedAppointment.notes && (
                  <div className="mini-item">
                    <div className="mini-item-body">
                      <strong>Notes</strong>
                      <span>{selectedAppointment.notes}</span>
                    </div>
                  </div>
                )}
              </div>
              <div className="modal-actions">
                {!isDoctor &&
                  paymentEnabled &&
                  selectedAppointment.paymentStatus !== 'paid' &&
                  ['pending', 'accepted'].includes(selectedAppointment.status) && (
                    <button
                      type="button"
                      className="btn-save"
                      disabled={actionBusyId === selectedAppointment.id}
                      onClick={() => {
                        const apptToPay = selectedAppointment;
                        setSelectedAppointment(null);
                        handlePayAppointment(apptToPay);
                      }}
                    >
                      💳 Pay ₹{selectedAppointment.consultationFee}
                    </button>
                  )}
                <button
                  type="button"
                  className="btn-cancel"
                  onClick={() => setSelectedAppointment(null)}
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Dashboard;
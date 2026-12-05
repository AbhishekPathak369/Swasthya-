# Swasthya+

Full-stack doctor appointment booking and symptom-based disease prediction application built with React + Vite, Node.js + Express, MongoDB + Mongoose, and a Python FastAPI ML service.

## Project Structure

- `frontend/` — React + Vite client application
- `backend/` — Node.js + Express REST API (Auth, Doctors, Appointments, Razorpay Payments, ML Proxy)
- `hybridmodel/` — Python FastAPI disease prediction service

## Environment Variables

### Backend (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` and configure:

```env
PORT=5000
MONGO_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
CLIENT_URL=http://localhost:5173

# Python ML Service
ML_SERVICE_URL=http://localhost:8000
ML_API_KEY=dev-secret-key-change-me

# Razorpay Test Mode (optional; online payment stays disabled until provided)
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
```

### Frontend (`frontend/.env`)

Copy `frontend/.env.example` to `frontend/.env` if overriding the default API URL:

```env
VITE_API_URL=http://localhost:5000
```

## Running Locally

### 1. Start the Backend

```bash
cd backend
npm install
npm run dev
```

Backend runs on `http://localhost:5000` (health check: `GET /health`).

### 2. Start the Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend runs on `http://localhost:5173`. To verify a production build:

```bash
npm run build
```

### 3. Start the Python ML Service (optional, for `/predictor`)

```bash
cd hybridmodel
pip install -r requirements.txt
uvicorn main:app --host 0.0.0.0 --port 8000 --reload
```

## Implemented API Endpoints

- `POST /api/auth/register` — Register patient or doctor (`patient` / `doctor`)
- `POST /api/auth/login` — User login
- `GET /api/auth/me` — Current authenticated user
- `GET /api/doctors` — List registered doctors
- `GET /api/doctors/:id` — Get single doctor profile
- `PUT /api/doctors/profile` — Update logged-in doctor's profile
- `POST /api/appointments` — Book appointment (patient)
- `GET /api/appointments/patient` — Patient's appointments
- `GET /api/appointments/doctor` — Doctor's appointments
- `PATCH /api/appointments/:id/status` — Accept, reject, or complete appointment (doctor)
- `PATCH /api/appointments/:id/cancel` — Cancel pending/accepted appointment (patient)
- `GET /api/appointments/stats` — Role-aware appointment statistics
- `GET /api/payments/config` — Check whether Razorpay test mode is enabled
- `POST /api/payments/create-order` — Create Razorpay order using stored consultation fee
- `POST /api/payments/verify` — Verify Razorpay payment signature server-side
- `POST /api/payments/fail` — Record failed payment attempt
- `POST /api/predict` — Proxy symptom prediction to the Python ML service

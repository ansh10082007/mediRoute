# MediRoute — Project Requirements

**Smart Ambulance Routing & Hospital Pre-Alert System**

> Note: This document captures the complete project specification provided for MediRoute (hackathon MVP). All hospital, ambulance, patient, and traffic data in the prototype are **SIMULATED DATA**.

---

## 1. Project Objective

MediRoute connects three stakeholders:

- **Emergency Dispatchers**
- **Ambulance Crews**
- **Hospital Staff**

The system helps identify the most suitable hospital for an emergency based on:

- ICU bed availability
- Specialist availability
- Ventilator availability
- Blood availability
- Hospital readiness confidence
- Estimated ambulance travel time
- Traffic conditions
- Road closures and flooding

Once a hospital is selected, the system sends an advance emergency notification (pre-alert) to the receiving hospital. If the selected hospital becomes unavailable, the system recommends an alternative eligible hospital.

MediRoute is a **decision-support platform**. It must never override clinical judgement or delay ambulance movement.

---

## 2. Required Technology Stack

### Frontend
- React.js with Vite
- Tailwind CSS
- React Router
- Lucide React (icons)
- Leaflet (maps)
- Socket.IO Client (real-time communication)

### Backend
- Node.js
- Express.js
- MongoDB
- Mongoose
- Socket.IO
- JWT authentication
- bcrypt (password hashing)

### Maps and Routing
- OpenStreetMap
- Leaflet
- OSRM routing API

### Deployment
- Frontend: Vercel
- Backend: Render
- Database: MongoDB Atlas
- Source code: GitHub

Use JavaScript throughout unless a specific dependency requires otherwise. Avoid unnecessary libraries and excessive abstraction.

---

## 3. Project Folder Structure

Root folder: `MediRoute/` (strictly separated `frontend/` and `backend/` folders — see `PROJECT_STATUS.md` for workspace root decision).

```text
MediRoute/
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── assets/
│   │   ├── components/
│   │   │   ├── Navbar.jsx
│   │   │   ├── Sidebar.jsx
│   │   │   ├── StatCard.jsx
│   │   │   ├── StatusBadge.jsx
│   │   │   ├── MapView.jsx
│   │   │   └── NotificationPanel.jsx
│   │   ├── pages/
│   │   │   ├── LandingPage.jsx
│   │   │   ├── LoginPage.jsx
│   │   │   ├── DispatcherDashboard.jsx
│   │   │   ├── AmbulanceDashboard.jsx
│   │   │   └── HospitalDashboard.jsx
│   │   ├── services/
│   │   │   └── api.js
│   │   ├── context/
│   │   │   └── AuthContext.jsx
│   │   ├── hooks/
│   │   ├── utils/
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── package.json
│   └── .env.example
│
├── backend/
│   ├── config/
│   │   └── db.js
│   ├── controllers/
│   │   ├── authController.js
│   │   ├── emergencyController.js
│   │   ├── hospitalController.js
│   │   ├── ambulanceController.js
│   │   └── simulationController.js
│   ├── models/
│   │   ├── User.js
│   │   ├── Hospital.js
│   │   ├── Emergency.js
│   │   └── Ambulance.js
│   ├── routes/
│   │   ├── authRoutes.js
│   │   ├── emergencyRoutes.js
│   │   ├── hospitalRoutes.js
│   │   ├── ambulanceRoutes.js
│   │   └── simulationRoutes.js
│   ├── middleware/
│   │   ├── authMiddleware.js
│   │   └── roleMiddleware.js
│   ├── services/
│   │   ├── hospitalMatchingService.js
│   │   ├── routingService.js
│   │   ├── readinessService.js
│   │   └── preAlertService.js
│   ├── socket/
│   │   └── socketHandler.js
│   ├── data/
│   │   └── seedData.js
│   ├── server.js
│   ├── seed.js
│   ├── package.json
│   └── .env.example
│
├── README.md
└── .gitignore
```

Additional files may be added when necessary while preserving strict frontend/backend separation.

---

## 4. Landing Page

Modern healthcare technology startup design including:

- MediRoute logo and navigation
- Hero section with main tagline:
  **"The Right Hospital. The Fastest Route. Zero Unnecessary Transfers."**
- Short explanation of the platform
- Three stakeholder cards:
  - Emergency Dispatch
  - Ambulance Coordination
  - Hospital Management
- How It Works section
- Key Features section
- Login button
- Explore Demo button (navigates to login page with demo-role selection)

No unnecessary marketing sections.

---

## 5. Authentication and Role-Based Access

Three roles: `dispatcher`, `ambulance`, `hospital`. No public registration.

### Seeded Demo Credentials
| Role | Email | Password | Associated Entity |
|---|---|---|---|
| Dispatcher | `dispatcher@mediroute.demo` | `Demo@123` | Dispatch Control |
| Ambulance Crew | `ambulance@mediroute.demo` | `Demo@123` | Demonstration Ambulance |
| Hospital Staff | `hospital@mediroute.demo` | `Demo@123` | CityCare Hospital (fictional) |

### Requirements
- Hash passwords using `bcrypt`
- Authenticate through backend APIs
- Use secure HTTP-only cookies for JWT authentication
- Protected frontend routes and role-based backend authorization
- Logout endpoint and flow
- Prevent access to unauthorized dashboards
- Restore authentication state on page refresh
- Three demo-role cards on login page that auto-populate credentials (user only clicks Login)

---

## 6. Dispatcher Dashboard

### A. Overview
Display:
- Active emergencies
- Available ambulances
- Hospitals currently marked ready
- Pending hospital confirmations
- Completed emergencies

### B. Mumbai Map
Leaflet + OpenStreetMap displaying:
- Hospital locations
- Ambulance locations
- Emergency locations
- Selected ambulance route
- Alternative route when available
- Fictional hospital and ambulance data with real Mumbai coordinates

### C. Register Emergency
Fields:
- Patient location
- Emergency type (`Cardiac emergency`, `Stroke`, `Major trauma`, `Respiratory emergency`, `Obstetric emergency`)
- Severity (`Critical`, `High`, `Moderate`)
- Required specialist
- ICU required
- Ventilator required
- Blood required (if applicable)

Submitting must send the emergency to the backend for processing.

### D. Hospital Recommendations
Display eligible hospitals ranked by suitability, showing:
- Hospital name & location
- Estimated travel time & distance
- ICU, specialist, ventilator, and blood (when relevant) availability
- Readiness confidence & data freshness
- Recommendation status
- Clear distinction between: Recommended hospital, Alternative hospitals, Hospitals that do not meet requirements
- Explanation of why the recommended hospital was selected
- Controls to assign an ambulance and confirm the destination

### E. Active Emergencies
Display ongoing emergencies with: Emergency ID, type, patient location, assigned ambulance, selected hospital, current status, and ETA. Allow monitoring.

---

## 7. Ambulance Dashboard

Display:
- Assigned emergency, type, severity
- Patient pickup location
- Assigned destination hospital
- Hospital acceptance status
- Estimated arrival time
- Navigation map
- Ambulance status

Status options:
- `Available`
- `Dispatched`
- `En route to patient`
- `Patient onboard`
- `En route to hospital`
- `Completed`

Capabilities & constraints:
- Crew can update ambulance status
- Real-time updates via Socket.IO
- Receives updated destination & route if dispatcher changes destination hospital
- Crew must NOT independently override dispatcher hospital assignments

---

## 8. Hospital Management Dashboard

Hospital accounts can only access their assigned hospital's information.

### A. Resource Management
Editable fields:
- Total ICU beds
- Available ICU beds
- Cardiologists on duty
- Neurosurgeons on duty
- Trauma team availability
- Ventilators available
- Blood availability

On update: save to MongoDB, broadcast via Socket.IO, refresh dispatcher views, update readiness info.

### B. Incoming Emergencies
Each notification includes:
- Emergency ID, type, severity
- Required specialist, ICU requirement, ventilator requirement
- Ambulance ETA

Actions:
- **Confirm Acceptance**
- **Decline / Capacity Unavailable** (notifies dispatcher & initiates alternative hospital recommendations)

### C. Hospital Status
Display: current readiness, resource availability, last updated timestamp, data freshness indicator.

---

## 9. Hospital Matching Engine

Actual backend matching algorithm (never just nearest hospital):

1. **Step 1 — Clinical Capability Filtering**
   - Filter hospitals on required capabilities (e.g., Cardiac + ICU + cardiologist).
   - Hospitals failing essential requirements must NOT be ranked as eligible.
   - Do NOT treat missing/unknown information as available.
2. **Step 2 — Readiness Confidence**
   - Score based on data freshness, hospital confirmation, resource verification, and availability info.
   - Clearly documented formula and configurable freshness thresholds:
     - Green: recently confirmed
     - Yellow: becoming outdated
     - Red: stale or unavailable
   - Unknown information must remain unknown (not auto-converted to available or unavailable).
3. **Step 3 — Route Calculation**
   - Use OSRM where available for distance, estimated travel time, and alternative routes.
   - Apply simulated traffic adjustments for the prototype (do NOT claim live traffic).
4. **Step 4 — Hospital Ranking**
   - Rank eligible hospitals using readiness confidence, estimated travel time, and resource availability.
   - Clinical eligibility always takes priority over distance.
   - Transparent, explainable scoring system.
5. **Step 5 — Hospital Confirmation**
   - Send pre-alert to recommended hospital.
   - Hospital accepts or declines.
   - Only after acceptance does the dispatcher confirm destination assignment.
   - If declined, recommend the next eligible hospital.

---

## 10. Real-Time Communication (Socket.IO)

Required events:
- `hospitalAvailabilityUpdated`
- `emergencyCreated`
- `hospitalPreAlert`
- `hospitalAccepted`
- `hospitalDeclined`
- `ambulanceAssigned`
- `ambulanceStatusUpdated`
- `destinationChanged`
- `emergencyCompleted`

All important changes must be processed by the backend and persisted to MongoDB (no fake frontend-only updates). Use proper authentication and hospital-specific room/event filtering so users cannot access another hospital's private information.

---

## 11. Simulated Hospital Data

Approximately **15 fictional hospitals** distributed across:
- Andheri, Bandra, Dadar, Sion, Powai, Kurla, Borivali, Thane, Navi Mumbai

Each record includes: name, location, coordinates, ICU capacity, available ICU beds, specialist availability, ventilator availability, blood availability, readiness status, last updated timestamp, data source.

Every fictional hospital MUST be labelled **`SIMULATED DATA`**. Do not use real hospital names with invented resource data. Repeatable, idempotent MongoDB seed script (no duplicates).

---

## 12. Simulated Traffic and Flooding

Mumbai Traffic & Road Conditions panel with fictional conditions:
- Western Express Highway: Heavy traffic
- JVLR: Moderate traffic
- LBS Marg: Normal traffic
- Hindmata: Waterlogging / road closure

Dispatcher can modify conditions. On change: recalculate affected routes, update ETA, avoid simulated closed roads where possible, update dispatcher dashboard. Clearly label all simulated traffic info. Deterministic, documented ETA adjustment model.

---

## 13. Emergency Simulation Mode

Feature: **`RUN DEMO SCENARIO`**

Example full workflow:
1. Register a cardiac emergency in Andheri East
2. Search eligible hospitals
3. Rank hospital recommendations
4. Send pre-alert
5. Hospital accepts emergency
6. Dispatcher assigns ambulance
7. Ambulance dashboard receives assignment
8. Hospital availability changes
9. Simulate selected hospital becoming unavailable
10. Dispatcher receives notification
11. Matching engine recommends another eligible hospital
12. Dispatcher confirms reassignment
13. Ambulance dashboard receives updated destination

Provide manual simulation controls too. All simulated actions must invoke actual backend functions.

---

## 14. Reset Demo Environment

Dispatcher-only feature with confirmation dialog and exact informational box text beside the button:

> "Why is this feature available?
> This prototype uses simulated hospital and emergency data. During demonstrations, changes made to hospital availability and emergency records are saved. Reset Demo restores the original dataset, allowing judges to test the system repeatedly from a clean starting state."

Behavior:
- Restore original hospital resource availability
- Clear previous demonstration emergencies
- Reset ambulance assignments and statuses
- Restore default traffic & road conditions
- Synchronize all dashboards
- Do NOT delete demo user accounts, app config, or unrelated records. Safe and repeatable.

---

## 15. UI Design

- Modern healthcare SaaS aesthetic, clean layouts, responsive (desktop-first for hackathon judges)
- Palette: deep navy, healthcare blue, white, light grey, green (available), red (critical/unavailable), amber (warnings)
- Loading states, empty states, toast notifications, confirmation dialogs
- Avoid excessive gradients, excessive animations, overcrowded dashboards, generic templates

---

## 16. Database Design (Core Mongoose Models)

- **User**: `name`, `email`, `passwordHash`, `role`, `hospitalId`, `ambulanceId`
- **Hospital**: `name`, `location`, `coordinates`, `resources`, `specialists`, `readinessStatus`, `dataSource`, `lastUpdated`
- **Ambulance**: `ambulanceId`, `location`, `status`, `assignedEmergency`
- **Emergency**: `emergencyId`, `location`, `emergencyType`, `severity`, `requirements`, `recommendedHospitals`, `assignedHospital`, `assignedAmbulance`, `status`, `createdAt`

---

## 17. API Requirements (Core REST Endpoints)

- **Auth**: `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- **Hospitals**: `GET /api/hospitals`, `GET /api/hospitals/:id`, `PUT /api/hospitals/:id/resources`
- **Emergencies**: `POST /api/emergencies`, `GET /api/emergencies`, `GET /api/emergencies/:id`, `POST /api/emergencies/:id/recommend`, `POST /api/emergencies/:id/assign`
- **Ambulances**: `GET /api/ambulances`, `PUT /api/ambulances/:id/status`
- **Simulation**: `POST /api/simulation/run`, `POST /api/simulation/reset`, `POST /api/simulation/traffic`

---

## 18. Privacy and Safety

- Fictional patient info only; minimal personal data; no public display of sensitive data
- RBAC; no exposed secrets/passwords; no unauthorized hospital modifications
- Clearly label simulated data; decision-support only (never override clinical/dispatcher judgement)
- Designed with India's Digital Personal Data Protection Act (DPDP), 2023 in mind (do NOT claim regulatory compliance or production clinical readiness)

---

## 19. Deployment Configuration

- Frontend (Vercel): `VITE_API_URL`, `VITE_SOCKET_URL`
- Backend (Render): `PORT`, `MONGODB_URI`, `JWT_SECRET`, `FRONTEND_URL`, `NODE_ENV`
- MongoDB Atlas
- Correct CORS, cross-origin cookies, and Socket.IO config
- README with overview, stack, installation, env setup, seeding, local dev, demo credentials, deployment instructions

---

## 20. Testing and Verification

Verify:
- Authentication (all 3 roles, invalid login rejected, unauthorized dashboard blocked, logout)
- Hospital matching (eligibility filtering, exclusions, unknown ≠ available, readiness + ETA ranking, alternatives)
- Real-time sync (hospital updates → dispatcher, acceptance → dispatcher, assignment → ambulance, destination change → ambulance)
- Simulation (emergency scenario, traffic, hospital unavailability, re-recommendation, reset demo)
- Error handling, DB connection failures, loading states, empty states, responsive layouts

---

## 21. Execution Rules & Final Deliverable

- All 12 original execution steps map into the approved 5-phase plan in `PROJECT_STATUS.md`.
- Complete, working source code with strict `frontend/` and `backend/` separation; no TODO placeholders or dead buttons.
- End-to-end persistence and real-time sync across all three dashboards via the same backend and MongoDB database.
- Documented fallback if any external API (e.g., OSRM) is unavailable.

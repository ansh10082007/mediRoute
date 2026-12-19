import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Activity,
  Ambulance,
  ArrowLeft,
  Building2,
  Headset,
  Lock,
  Mail,
  AlertCircle,
  Loader2,
} from 'lucide-react';
import { useAuth, ROLE_HOME_PATH } from '../context/AuthContext.jsx';
import { authAPI } from '../services/api.js';

const STATIC_DEMO_HOSPITALS = [
  { code: 'HOSP-CITYCARE', name: 'CityCare Hospital', area: 'Andheri', email: 'hospital@mediroute.demo' },
  { code: 'HOSP-WESTGATE', name: 'WestGate Heart & Trauma Centre', area: 'Andheri', email: 'hospital.westgate@mediroute.demo' },
  { code: 'HOSP-COASTAL', name: 'CoastalCare General Hospital', area: 'Bandra', email: 'hospital.coastal@mediroute.demo' },
  { code: 'HOSP-SEAVIEW', name: 'SeaView Specialty Medical Institute', area: 'Bandra', email: 'hospital.seaview@mediroute.demo' },
  { code: 'HOSP-NORTHSTAR', name: 'NorthStar Apex Hospital', area: 'Borivali', email: 'hospital.northstar@mediroute.demo' },
  { code: 'HOSP-BAYSIDE', name: 'Bayside Critical Care Clinic', area: 'Dadar', email: 'hospital.bayside@mediroute.demo' },
  { code: 'HOSP-CENTRALMETRO', name: 'Central Metro Multispeciality', area: 'Dadar', email: 'hospital.centralmetro@mediroute.demo' },
  { code: 'HOSP-MIDTOWN', name: 'Midtown Emergency Medical Centre', area: 'Kurla', email: 'hospital.midtown@mediroute.demo' },
  { code: 'HOSP-HARBOUR', name: 'HarbourPoint Medical Centre', area: 'Navi Mumbai', email: 'hospital.harbour@mediroute.demo' },
  { code: 'HOSP-PALMRIDGE', name: 'PalmRidge Regional Hospital', area: 'Navi Mumbai', email: 'hospital.palmridge@mediroute.demo' },
  { code: 'HOSP-HILLCREST', name: 'Hillcrest Neuro & Heart Institute', area: 'Powai', email: 'hospital.hillcrest@mediroute.demo' },
  { code: 'HOSP-LAKEFRONT', name: 'Lakefront LifeSciences Hospital', area: 'Powai', email: 'hospital.lakefront@mediroute.demo' },
  { code: 'HOSP-EASTBRIDGE', name: 'EastBridge Trauma & Cardiac Hospital', area: 'Sion', email: 'hospital.eastbridge@mediroute.demo' },
  { code: 'HOSP-CREEKVIEW', name: 'CreekView Multispeciality Hospital', area: 'Thane', email: 'hospital.creekview@mediroute.demo' },
  { code: 'HOSP-GREENVALLY', name: 'GreenValley Care Hospital', area: 'Thane', email: 'hospital.greenvally@mediroute.demo' },
];

const STATIC_ROLES = [
  {
    role: 'dispatcher',
    label: 'Emergency Dispatcher',
    subtitle: 'Central Dispatch Control',
    email: 'dispatcher@mediroute.demo',
    password: 'Demo@123',
    icon: Headset,
  },
  {
    role: 'ambulance',
    label: 'Ambulance Crew',
    subtitle: 'Unit Alpha (AMB-101)',
    email: 'ambulance@mediroute.demo',
    password: 'Demo@123',
    icon: Ambulance,
  },
];

export default function LoginPage() {
  const { login, authNotice } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isDemoMode = searchParams.get('demo') === '1';

  const [demoHospitals, setDemoHospitals] = useState(STATIC_DEMO_HOSPITALS);
  const [selectedHospitalCode, setSelectedHospitalCode] = useState('HOSP-CITYCARE');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedRole, setSelectedRole] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    authAPI
      .demoHospitals()
      .then((res) => {
        if (active && Array.isArray(res.hospitals) && res.hospitals.length > 0) {
          setDemoHospitals(res.hospitals);
          setSelectedHospitalCode((prev) =>
            res.hospitals.some((h) => h.code === prev) ? prev : res.hospitals[0].code
          );
        }
      })
      .catch(() => {
        // Keep static fictional fallback list if backend is unreachable
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedHospital =
    demoHospitals.find((h) => h.code === selectedHospitalCode) || demoHospitals[0];

  const handleSelectDemo = (demo) => {
    setSelectedRole(demo.role);
    setEmail(demo.email);
    setPassword(demo.password);
    setError('');
  };

  const handleSelectHospitalRole = (hospitalObj = selectedHospital) => {
    if (!hospitalObj) return;
    setSelectedRole('hospital');
    setSelectedHospitalCode(hospitalObj.code);
    setEmail(hospitalObj.email);
    setPassword('Demo@123');
    setError('');
  };

  const handleHospitalDropdownChange = (e) => {
    const code = e.target.value;
    const found = demoHospitals.find((h) => h.code === code);
    if (found) {
      handleSelectHospitalRole(found);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const user = await login(email, password);
      navigate(ROLE_HOME_PATH[user.role] || '/', { replace: true });
    } catch (err) {
      setError(err.message || 'Login failed. Please check your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-center bg-slate-50 px-4 py-10">
      <div className="mx-auto w-full max-w-4xl">
        <div className="mb-4">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 transition hover:text-navy-950"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to MediRoute Home
          </Link>
        </div>

        {/* Header */}
        <div className="mb-8 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-navy-900 text-white shadow-sm">
            <Activity className="h-6 w-6" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-navy-950">MediRoute</h1>
          <p className="mt-1 text-sm text-slate-600">
            Smart Ambulance Routing &amp; Hospital Pre-Alert System
          </p>
        </div>

        <div className="grid gap-6 md:grid-cols-5">
          {/* Demo role selection */}
          <div
            className={`space-y-3 rounded-2xl md:col-span-2 ${
              isDemoMode ? 'bg-sky-50/70 p-3 ring-1 ring-health-500/40' : ''
            }`}
          >
            <p className="text-xs font-semibold tracking-wider text-slate-500 uppercase">
              Select a Demo Role
            </p>

            {STATIC_ROLES.map((demo) => {
              const Icon = demo.icon;
              const isSelected = selectedRole === demo.role;
              return (
                <button
                  key={demo.role}
                  type="button"
                  onClick={() => handleSelectDemo(demo)}
                  className={`w-full rounded-xl border p-4 text-left transition ${
                    isSelected
                      ? 'border-health-600 bg-health-50 ring-1 ring-health-600'
                      : 'border-slate-200 bg-white hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-start gap-3">
                    <div
                      className={`rounded-lg p-2 ${
                        isSelected
                          ? 'bg-health-600 text-white'
                          : 'bg-slate-100 text-navy-900'
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-navy-950">{demo.label}</p>
                      <p className="text-xs text-slate-600">{demo.subtitle}</p>
                      <p className="mt-1 font-mono text-[11px] text-slate-500">
                        {demo.email}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}

            {/* Hospital Staff role card WITH dropdown for all 15 hospitals */}
            <div
              className={`rounded-xl border p-4 transition ${
                selectedRole === 'hospital'
                  ? 'border-health-600 bg-health-50 ring-1 ring-health-600'
                  : 'border-slate-200 bg-white hover:border-slate-300'
              }`}
            >
              <button
                type="button"
                onClick={() => handleSelectHospitalRole(selectedHospital)}
                className="flex w-full items-start gap-3 text-left"
              >
                <div
                  className={`rounded-lg p-2 ${
                    selectedRole === 'hospital'
                      ? 'bg-health-600 text-white'
                      : 'bg-slate-100 text-navy-900'
                  }`}
                >
                  <Building2 className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-navy-950">Hospital Staff</p>
                  <p className="truncate text-xs text-slate-600">
                    {selectedHospital?.name} ({selectedHospital?.area})
                  </p>
                  <p className="mt-1 truncate font-mono text-[11px] text-slate-500">
                    {selectedHospital?.email}
                  </p>
                </div>
              </button>

              <div className="mt-3 border-t border-slate-200/80 pt-3">
                <label
                  htmlFor="demo-hospital-select"
                  className="mb-1 block text-[11px] font-semibold tracking-wide text-slate-600 uppercase"
                >
                  Choose Hospital ({demoHospitals.length})
                </label>
                <select
                  id="demo-hospital-select"
                  value={selectedHospitalCode}
                  onChange={handleHospitalDropdownChange}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-health-600 focus:ring-2 focus:ring-health-600/20 focus:outline-none"
                >
                  {demoHospitals.map((h) => (
                    <option key={h.code} value={h.code}>
                      {h.name} — {h.area}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              <span className="font-semibold">SIMULATED DATA:</span> Demo accounts use
              fictional hospital, ambulance, and emergency records. Public registration is
              disabled.
            </div>
          </div>

          {/* Sign-in form */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8 md:col-span-3">
            <h2 className="text-lg font-semibold text-navy-950">Sign in to MediRoute</h2>
            <p className="mt-1 text-sm text-slate-600">
              Choose a demo role (or pick any hospital from the dropdown) to auto-fill
              credentials, then click Login.
            </p>

            {(error || authNotice) && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error || authNotice}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="email"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Email address
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="email"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="dispatcher@mediroute.demo"
                    className="w-full rounded-lg border border-slate-300 py-2.5 pr-3 pl-9 text-sm text-slate-900 placeholder-slate-400 focus:border-health-600 focus:ring-2 focus:ring-health-600/20 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="mb-1.5 block text-sm font-medium text-slate-700"
                >
                  Password
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="password"
                    name="password"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full rounded-lg border border-slate-300 py-2.5 pr-3 pl-9 text-sm text-slate-900 placeholder-slate-400 focus:border-health-600 focus:ring-2 focus:ring-health-600/20 focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitting ? 'Signing in...' : 'Login'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}

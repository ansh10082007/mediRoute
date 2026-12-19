import { Link } from 'react-router-dom';
import {
  Activity,
  Ambulance,
  ArrowRight,
  Building2,
  CheckCircle2,
  Clock,
  Headset,
  MapPinned,
  RefreshCcw,
  ShieldCheck,
  Sparkles,
  Stethoscope,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

const STAKEHOLDERS = [
  {
    title: 'Emergency Dispatch',
    icon: Headset,
    description:
      'Register emergencies, compare clinically eligible hospitals ranked by readiness and ETA, send pre-alerts, and monitor active units on a live Mumbai map.',
    highlights: ['Readiness-based ranking', 'Traffic & flood awareness', 'Instant re-routing'],
  },
  {
    title: 'Ambulance Coordination',
    icon: Ambulance,
    description:
      'Receive confirmed emergency assignments, pickup and destination coordinates, hospital acceptance status, and real-time route changes without delay.',
    highlights: ['Clear status progression', 'Live destination updates', 'No manual guesswork'],
  },
  {
    title: 'Hospital Management',
    icon: Building2,
    description:
      'Update ICU beds, ventilators, specialists, and blood availability in seconds. Accept or decline incoming emergency pre-alerts before dispatch.',
    highlights: ['Unknown-safe status', 'Freshness indicators', 'Advance pre-alerting'],
  },
];

const HOW_IT_WORKS = [
  {
    step: '01',
    title: 'Register Emergency',
    text: 'Dispatcher logs patient location, emergency type, severity, and required critical resources (ICU, specialist, ventilator, blood).',
  },
  {
    step: '02',
    title: 'Filter & Score Hospitals',
    text: 'The matching engine excludes hospitals lacking required capabilities, checks data freshness, and ranks eligible hospitals by readiness and ETA.',
  },
  {
    step: '03',
    title: 'Pre-Alert & Confirm',
    text: 'The recommended hospital receives an advance notification to Accept or Decline before the ambulance destination is confirmed.',
  },
  {
    step: '04',
    title: 'Coordinate & Adapt',
    text: 'If capacity drops or roads flood, MediRoute notifies the dispatcher, recommends an alternative hospital, and updates the ambulance route.',
  },
];

const FEATURES = [
  {
    icon: Stethoscope,
    title: 'Clinical Capability Filtering',
    text: 'Never routes a cardiac or stroke patient purely to the nearest building. Essential resources must be verified available.',
  },
  {
    icon: ShieldCheck,
    title: 'Unknown-Safe Modelling',
    text: 'Missing or stale hospital data is explicitly marked unknown or outdated — never assumed ready.',
  },
  {
    icon: Clock,
    title: 'Readiness Confidence & Freshness',
    text: 'Green, yellow, and red freshness indicators show dispatchers how recently hospital capacity was confirmed.',
  },
  {
    icon: MapPinned,
    title: 'Traffic & Flooding Simulation',
    text: 'Evaluates Mumbai corridors including Western Express Highway, JVLR, LBS Marg, and waterlogging closures like Hindmata.',
  },
  {
    icon: RefreshCcw,
    title: 'Alternative Hospital Re-Routing',
    text: 'When a hospital declines or loses ICU availability, the next eligible facility is immediately surfaced for confirmation.',
  },
  {
    icon: Sparkles,
    title: 'Interactive Demo & Reset',
    text: 'Judges can explore the complete three-stakeholder flow and cleanly reset simulated records anytime.',
  },
];

export default function LandingPage() {
  const { user, roleHomePath } = useAuth();

  return (
    <div className="min-h-screen bg-white text-slate-900">
      {/* Top navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-navy-900 text-white">
              <Activity className="h-5 w-5" />
            </div>
            <span className="text-lg font-bold tracking-tight text-navy-950">MediRoute</span>
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-slate-600 md:flex">
            <a href="#stakeholders" className="transition hover:text-navy-950">
              Stakeholders
            </a>
            <a href="#how-it-works" className="transition hover:text-navy-950">
              How It Works
            </a>
            <a href="#features" className="transition hover:text-navy-950">
              Features
            </a>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              to={user ? roleHomePath : '/login'}
              className="rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
            >
              {user ? 'Dashboard' : 'Login'}
            </Link>
            <Link
              to="/login?demo=1"
              className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-2 text-sm font-semibold text-white transition hover:bg-navy-800"
            >
              Explore Demo
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero section */}
      <section className="border-b border-slate-200 bg-slate-50">
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:py-24">
          <div className="lg:col-span-7">
            <span className="inline-flex items-center gap-2 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-health-600">
              Smart Ambulance Routing &amp; Hospital Pre-Alert System
            </span>
            <h1 className="mt-5 text-3xl font-bold tracking-tight text-navy-950 sm:text-5xl sm:leading-[1.12]">
              The Right Hospital. The Fastest Route. Zero Unnecessary Transfers.
            </h1>
            <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg">
              MediRoute helps emergency dispatchers, ambulance crews, and receiving hospitals
              coordinate around verified clinical readiness—ICU beds, specialists, ventilators,
              blood availability, and Mumbai traffic conditions—not proximity alone.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/login?demo=1"
                className="inline-flex items-center gap-2 rounded-lg bg-navy-900 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-navy-800"
              >
                Explore Demo
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Login
              </Link>
            </div>
            <p className="mt-4 text-xs text-slate-500">
              Decision-support hackathon prototype using strictly fictional, simulated Mumbai
              hospital and traffic data.
            </p>
          </div>

          {/* Decision preview card */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase">
                    Sample Match Explanation
                  </p>
                  <p className="text-sm font-bold text-navy-950">
                    Cardiac Emergency • Andheri East
                  </p>
                </div>
                <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800">
                  SIMULATED DATA
                </span>
              </div>

              <div className="mt-4 space-y-3">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-800">
                      RECOMMENDED
                    </span>
                    <span className="text-xs font-semibold text-emerald-700">9 min ETA</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-navy-950">CityCare Hospital</p>
                  <p className="mt-1 text-xs text-slate-600">
                    5 ICU beds • 2 Cardiologists • 4 Ventilators • Confirmed 4 min ago
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-600">
                      ALTERNATIVE ELIGIBLE
                    </span>
                    <span className="text-xs font-medium text-slate-600">16 min ETA</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-navy-950">
                    Lakefront LifeSciences Hospital
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    7 ICU beds • 3 Cardiologists • Moderate JVLR traffic
                  </p>
                </div>

                <div className="rounded-xl border border-red-200 bg-red-50/60 p-3.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-red-700">
                      EXCLUDED — INELIGIBLE
                    </span>
                    <span className="text-xs font-medium text-red-600">12 min ETA</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-navy-950">
                    WestGate Heart &amp; Trauma Centre
                  </p>
                  <p className="mt-1 text-xs text-slate-600">
                    0 ICU beds available — prevents unnecessary diversion transfer.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Stakeholders */}
      <section id="stakeholders" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold tracking-wider text-health-600 uppercase">
            One Connected Platform
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-navy-950 sm:text-3xl">
            Built for all three emergency stakeholders
          </h2>
          <p className="mt-2 text-sm text-slate-600 sm:text-base">
            Every role operates through a single coordinated workflow with role-based access
            and real-time updates.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {STAKEHOLDERS.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.title}
                className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 text-white">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-navy-950">{item.title}</h3>
                <p className="mt-2 flex-1 text-sm leading-relaxed text-slate-600">
                  {item.description}
                </p>
                <ul className="mt-4 space-y-2 border-t border-slate-100 pt-4">
                  {item.highlights.map((hl) => (
                    <li
                      key={hl}
                      className="flex items-center gap-2 text-xs font-medium text-slate-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      {hl}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="border-y border-slate-200 bg-slate-50">
        <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold tracking-wider text-health-600 uppercase">
              Workflow
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-tight text-navy-950 sm:text-3xl">
              How MediRoute works
            </h2>
          </div>

          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {HOW_IT_WORKS.map((item) => (
              <div
                key={item.step}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <span className="font-mono text-xs font-bold text-health-600">
                  STEP {item.step}
                </span>
                <h3 className="mt-2 text-base font-semibold text-navy-950">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold tracking-wider text-health-600 uppercase">
            Key Capabilities
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-navy-950 sm:text-3xl">
            Designed for reliability under uncertainty
          </h2>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feat) => {
            const Icon = feat.icon;
            return (
              <div
                key={feat.title}
                className="rounded-xl border border-slate-200 bg-white p-5"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-health-50 text-health-600">
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-3 text-sm font-semibold text-navy-950">{feat.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{feat.text}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-navy-950 text-slate-300">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-md bg-health-500 text-white">
              <Activity className="h-4 w-4" />
            </div>
            <span className="font-semibold text-white">MediRoute</span>
            <span className="text-slate-500">•</span>
            <span>Hackathon MVP Prototype</span>
          </div>
          <p className="text-slate-400">
            Decision-support only; does not replace clinical judgement. Fictional simulated
            data designed with DPDP Act 2023 privacy principles in mind.
          </p>
        </div>
      </footer>
    </div>
  );
}

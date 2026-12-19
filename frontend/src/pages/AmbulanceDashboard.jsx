import { useCallback, useEffect, useState } from 'react';
import {
  Ambulance as AmbulanceIcon,
  Building2,
  Clock,
  Info,
  Lock,
  Map as MapIcon,
  MapPin,
  Navigation,
  ShieldCheck,
} from 'lucide-react';
import Navbar from '../components/Navbar.jsx';
import Sidebar from '../components/Sidebar.jsx';
import StatCard from '../components/StatCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import MapView from '../components/MapView.jsx';
import NotificationPanel from '../components/NotificationPanel.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useSocket } from '../hooks/useSocket.js';
import { ambulanceAPI } from '../services/api.js';
import {
  ALT_ROUTE_COORDS,
  AMBULANCE_STATUS_OPTIONS,
  INITIAL_AMBULANCES,
  INITIAL_EMERGENCIES,
  INITIAL_HOSPITALS,
  PRIMARY_ROUTE_COORDS,
} from '../data/previewData.js';

const SIDEBAR_ITEMS = [
  { key: 'mission', label: 'Assigned Mission', icon: Navigation },
  { key: 'map', label: 'Navigation Map', icon: MapIcon },
  { key: 'status', label: 'Unit Status', icon: AmbulanceIcon },
];

export default function AmbulanceDashboard() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState('mission');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [dataMode, setDataMode] = useState('loading');
  const [dataError, setDataError] = useState(null);
  const [busy, setBusy] = useState(false);

  const fallbackUnit = INITIAL_AMBULANCES[0];
  const fallbackEmergency = INITIAL_EMERGENCIES[0];
  const fallbackDest = INITIAL_HOSPITALS.find(
    (h) => h.id === fallbackEmergency.assignedHospitalId
  );

  const [ambulanceDbId, setAmbulanceDbId] = useState(null);
  const [unitCode, setUnitCode] = useState(
    user?.ambulance?.ambulanceId || fallbackUnit.id
  );
  const [unitStatus, setUnitStatus] = useState(fallbackUnit.status);
  const [unitLocation, setUnitLocation] = useState(fallbackUnit.location);
  const [emergency, setEmergency] = useState(fallbackEmergency);
  const [destination, setDestination] = useState(fallbackDest);
  const [notifications, setNotifications] = useState([]);

  const loadLiveAmbulance = useCallback(async () => {
    try {
      const res = await ambulanceAPI.list();
      const amb = res.ambulances?.[0];
      if (amb) {
        setAmbulanceDbId(amb._id);
        setUnitCode(amb.ambulanceId);
        setUnitStatus(amb.status);
        setUnitLocation(amb.location);
        if (amb.assignedEmergency) {
          setEmergency({
            emergencyId: amb.assignedEmergency.emergencyId,
            emergencyType: amb.assignedEmergency.emergencyType,
            severity: amb.assignedEmergency.severity,
            location: amb.assignedEmergency.location,
            hospitalAcceptance: amb.assignedEmergency.preAlert?.status || 'accepted',
            etaMinutes: amb.assignedEmergency.routeInfo?.etaMinutes ?? null,
            routeInfo: amb.assignedEmergency.routeInfo || null,
          });
        } else {
          setEmergency(null);
        }
        setDestination(amb.destinationHospital || null);
      }
      setDataMode('live');
      setDataError(null);
    } catch (err) {
      const reason = err.status
        ? `API Error (${err.status}): ${err.message}`
        : err.message || 'Cannot reach backend API.';
      setDataError(reason);
      if (err.status !== 503 && err.status !== 0) {
        showToast(reason, 'error');
      }
      setDataMode('preview');
    }
  }, [showToast]);

  useEffect(() => {
    loadLiveAmbulance();
  }, [loadLiveAmbulance]);

  const { connected: socketConnected } = useSocket(
    {
      ambulanceAssigned: (payload) => {
        loadLiveAmbulance();
        setNotifications((prev) => [
          {
            id: `a-${Date.now()}`,
            tone: 'alert',
            title: 'New Emergency Assigned',
            message: `${payload.emergency?.emergencyId} → ${payload.hospital?.name || 'Destination'}.`,
            time: 'Just now',
          },
          ...prev,
        ]);
        showToast(
          `Assigned to ${payload.emergency?.emergencyId} → ${payload.hospital?.name}!`,
          'info'
        );
      },
      destinationChanged: (payload) => {
        loadLiveAmbulance();
        setNotifications((prev) => [
          {
            id: `a-${Date.now()}`,
            tone: 'alert',
            title: 'Destination Hospital Updated',
            message: `Dispatcher reassigned destination to ${payload.newHospital?.name}. Route refreshed.`,
            time: 'Just now',
          },
          ...prev,
        ]);
        showToast(
          `Destination updated to ${payload.newHospital?.name}!`,
          'warning'
        );
      },
      emergencyCompleted: () => {
        loadLiveAmbulance();
      },
      trafficUpdated: () => {
        loadLiveAmbulance();
        setNotifications((prev) => [
          {
            id: `a-${Date.now()}`,
            tone: 'info',
            title: 'Route ETA Updated',
            message: 'Simulated traffic conditions changed; route ETA recalculated.',
            time: 'Just now',
          },
          ...prev,
        ]);
      },
      demoReset: () => {
        loadLiveAmbulance();
        setNotifications((prev) => [
          {
            id: `a-${Date.now()}`,
            tone: 'info',
            title: 'Demo Environment Reset',
            message: 'Ambulance status and assignments restored.',
            time: 'Just now',
          },
          ...prev,
        ]);
      },
    },
    dataMode === 'live'
  );

  const handleStatusUpdate = async (newStatus) => {
    const label =
      AMBULANCE_STATUS_OPTIONS.find((s) => s.key === newStatus)?.label || newStatus;

    if (dataMode === 'live' && ambulanceDbId) {
      setBusy(true);
      try {
        await ambulanceAPI.updateStatus(ambulanceDbId, { status: newStatus });
        await loadLiveAmbulance();
        setNotifications((prev) => [
          {
            id: `a-${Date.now()}`,
            tone: newStatus === 'completed' ? 'success' : 'info',
            title: 'Status saved',
            message: `${unitCode} updated to "${label}".`,
            time: 'Just now',
          },
          ...prev,
        ]);
        showToast(`Status updated to "${label}" in MongoDB.`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setBusy(false);
      }
      return;
    }

    setUnitStatus(newStatus);
    showToast(`UI Preview: status set to "${label}" (DB offline).`, 'warning');
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar
        roleLabel="Ambulance Crew"
        entityLabel={unitCode}
        items={SIDEBAR_ITEMS}
        activeKey={activeTab}
        onSelect={setActiveTab}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar
          title="Ambulance Crew Dashboard"
          subtitle="Assigned emergency, navigation route & live unit status"
          unreadCount={notifications.length}
          onToggleNotifications={() => setNotifOpen((v) => !v)}
          onToggleSidebar={() => setSidebarOpen(true)}
          showPreviewBadge={false}
        />

        <main className="flex-1 p-4 sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
            <span className="flex items-center gap-2">
              <Info className="h-4 w-4 shrink-0 text-amber-700" />
              {dataMode === 'live'
                ? 'Connected to live MongoDB API (SIMULATED DATA) with real-time Socket.IO dispatch updates.'
                : `Showing Local UI Preview: ${dataError || 'Could not load live data from the backend API.'}`}
            </span>
            <div className="flex items-center gap-2">
              {dataMode === 'live' && (
                <StatusBadge
                  label={socketConnected ? 'Socket.IO Live' : 'Reconnecting'}
                  variant={socketConnected ? 'green' : 'amber'}
                  dot
                />
              )}
              <StatusBadge
                label={dataMode === 'live' ? 'LIVE API • SIMULATED' : 'UI PREVIEW (API ERROR)'}
                variant={dataMode === 'live' ? 'green' : 'amber'}
                dot
              />
            </div>
          </div>

          <div className="grid gap-6 xl:grid-cols-12">
            <div className={notifOpen ? 'xl:col-span-8' : 'xl:col-span-12'}>
              {activeTab === 'mission' && (
                <div className="space-y-6">
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <StatCard
                      label="Assigned Emergency"
                      value={emergency?.emergencyId || 'None'}
                      sublabel={emergency?.emergencyType || 'Standing by'}
                      icon={Navigation}
                      accent="red"
                    />
                    <StatCard
                      label="Estimated Arrival"
                      value={emergency?.etaMinutes != null ? `${emergency.etaMinutes} min` : '—'}
                      sublabel="Simulated traffic ETA"
                      icon={Clock}
                      accent="blue"
                    />
                    <StatCard
                      label="Hospital Status"
                      value={emergency?.hospitalAcceptance || '—'}
                      sublabel={destination?.name || 'No destination'}
                      icon={Building2}
                      accent={emergency?.hospitalAcceptance === 'accepted' ? 'green' : 'amber'}
                    />
                    <StatCard
                      label="Unit Status"
                      value={
                        AMBULANCE_STATUS_OPTIONS.find((s) => s.key === unitStatus)?.label ||
                        unitStatus
                      }
                      sublabel={unitCode}
                      icon={AmbulanceIcon}
                      accent="navy"
                    />
                  </div>

                  {emergency ? (
                    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                      <div className="grid gap-5 md:grid-cols-2">
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase">
                            <MapPin className="h-4 w-4 text-red-600" />
                            Patient Pickup Location
                          </div>
                          <p className="mt-2 text-sm font-semibold text-navy-950">
                            {emergency.location?.address}
                          </p>
                        </div>
                        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                          <div className="flex items-center justify-between">
                            <span className="flex items-center gap-2 text-xs font-semibold text-slate-500 uppercase">
                              <Building2 className="h-4 w-4 text-emerald-600" />
                              Destination Hospital
                            </span>
                            <span className="inline-flex items-center gap-1 rounded bg-slate-200/80 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                              <Lock className="h-3 w-3" /> Dispatcher Controlled
                            </span>
                          </div>
                          <p className="mt-2 text-sm font-semibold text-navy-950">
                            {destination?.name || 'Pending confirmation'}
                          </p>
                        </div>
                      </div>
                      <p className="mt-4 flex items-center gap-2 text-xs text-slate-500">
                        <ShieldCheck className="h-4 w-4 text-health-600" />
                        Ambulance crews cannot independently override dispatcher hospital
                        assignments.
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                      {unitCode} is currently standing by with no active emergency assigned.
                    </div>
                  )}

                  <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                    <h3 className="text-base font-semibold text-navy-950">
                      Update Ambulance Status
                    </h3>
                    <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                      {AMBULANCE_STATUS_OPTIONS.map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          disabled={busy}
                          onClick={() => handleStatusUpdate(opt.key)}
                          className={`rounded-xl border px-4 py-3 text-left text-sm font-medium transition ${
                            unitStatus === opt.key
                              ? 'border-health-600 bg-health-50 text-navy-950 ring-1 ring-health-600'
                              : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'map' && (
                <MapView
                  hospitals={destination ? [destination] : []}
                  ambulances={[{ id: unitCode, location: unitLocation, status: unitStatus }]}
                  emergency={emergency}
                  primaryRoute={emergency?.routeInfo?.geometry || PRIMARY_ROUTE_COORDS}
                  altRoute={emergency?.routeInfo?.altGeometry || ALT_ROUTE_COORDS}
                  routeMeta={emergency?.routeInfo}
                  center={[unitLocation?.lat || 19.1155, unitLocation?.lng || 72.8615]}
                  zoom={13}
                  heightClass="h-[520px]"
                />
              )}

              {activeTab === 'status' && (
                <div className="grid gap-6 lg:grid-cols-2">
                  <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                    <h2 className="text-base font-semibold text-navy-950">
                      Ambulance Status Controls
                    </h2>
                    <div className="mt-4 space-y-2.5">
                      {AMBULANCE_STATUS_OPTIONS.map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          disabled={busy}
                          onClick={() => handleStatusUpdate(opt.key)}
                          className={`flex w-full items-center justify-between rounded-xl border px-4 py-3 text-sm font-medium ${
                            unitStatus === opt.key
                              ? 'border-health-600 bg-health-50 text-navy-950 ring-1 ring-health-600'
                              : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <span>{opt.label}</span>
                          {unitStatus === opt.key && (
                            <StatusBadge label="Current" variant="blue" dot />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                  <NotificationPanel notifications={notifications} />
                </div>
              )}
            </div>

            {notifOpen && (
              <div className="xl:col-span-4">
                <NotificationPanel
                  notifications={notifications}
                  onClose={() => setNotifOpen(false)}
                />
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

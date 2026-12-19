import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BedDouble,
  BellRing,
  CheckCircle2,
  Clock,
  Droplets,
  Info,
  Save,
  ShieldCheck,
  Stethoscope,
  XCircle,
} from 'lucide-react';
import Navbar from '../components/Navbar.jsx';
import Sidebar from '../components/Sidebar.jsx';
import StatCard from '../components/StatCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import NotificationPanel from '../components/NotificationPanel.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useSocket } from '../hooks/useSocket.js';
import { emergencyAPI, hospitalAPI } from '../services/api.js';
import { INITIAL_HOSPITALS, SPECIALIST_LABELS } from '../data/previewData.js';

const SIDEBAR_ITEMS = [
  { key: 'alerts', label: 'Incoming Emergencies', icon: BellRing },
  { key: 'resources', label: 'Resource Management', icon: BedDouble },
  { key: 'status', label: 'Hospital Status', icon: Activity },
];

const PREVIEW_ALERTS = [
  {
    _id: null,
    id: 'EMR-1001',
    emergencyType: 'Cardiac emergency',
    severity: 'critical',
    requiredSpecialist: 'Cardiologist',
    icuRequired: true,
    ventilatorRequired: true,
    etaMinutes: 9,
    status: 'pending',
    receivedAt: '2 min ago',
  },
];

function NullableNumberInput({ label, value, onChange }) {
  const isUnknown = value === null || value === undefined;
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <label className="text-xs font-semibold text-slate-700">{label}</label>
        <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-600">
          <input
            type="checkbox"
            checked={isUnknown}
            onChange={(e) => onChange(e.target.checked ? null : 0)}
            className="h-3.5 w-3.5 rounded border-slate-300 text-health-600"
          />
          Unknown
        </label>
      </div>
      {isUnknown ? (
        <div className="rounded-lg border border-dashed border-slate-300 bg-white px-3 py-2 text-xs text-slate-500">
          Unknown / Unverified (never treated as available)
        </div>
      ) : (
        <input
          type="number"
          min={0}
          value={value}
          onChange={(e) => {
            const parsed = Number(e.target.value);
            onChange(Number.isNaN(parsed) || parsed < 0 ? 0 : Math.floor(parsed));
          }}
          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-navy-950 focus:border-health-600 focus:outline-none"
        />
      )}
    </div>
  );
}

export default function HospitalDashboard() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState('alerts');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [dataMode, setDataMode] = useState('loading');
  const [dataError, setDataError] = useState(null);
  const [busy, setBusy] = useState(false);

  const fallbackHospital = INITIAL_HOSPITALS[0];
  const [hospitalId, setHospitalId] = useState(null);
  const [hospitalName, setHospitalName] = useState(
    user?.hospital?.name || fallbackHospital.name
  );
  const [hospitalLocation, setHospitalLocation] = useState(
    user?.hospital?.location || ''
  );
  const [resources, setResources] = useState({ ...fallbackHospital.resources });
  const [specialists, setSpecialists] = useState({ ...fallbackHospital.specialists });
  const [freshness, setFreshness] = useState('green');
  const [freshnessLabel, setFreshnessLabel] = useState('Fresh (Confirmed)');
  const [readinessStatus, setReadinessStatus] = useState('ready');
  const [lastUpdatedLabel, setLastUpdatedLabel] = useState('4 min ago');

  const [alerts, setAlerts] = useState(PREVIEW_ALERTS);
  const [declineTarget, setDeclineTarget] = useState(null);
  const [declineReason, setDeclineReason] = useState('ICU beds temporarily occupied');
  const [notifications, setNotifications] = useState([]);

  const loadLiveHospital = useCallback(async () => {
    try {
      const [hRes, eRes] = await Promise.all([
        hospitalAPI.list(),
        emergencyAPI.list(),
      ]);
      const h = hRes.hospitals?.[0];
      if (h) {
        setHospitalId(h._id);
        setHospitalName(h.name);
        setHospitalLocation(h.location);
        setResources({ ...h.resources });
        setSpecialists({ ...h.specialists });
        setReadinessStatus(h.readinessStatus);
        setFreshness(h.readiness?.freshnessStatus || 'unknown');
        setFreshnessLabel(h.readiness?.freshnessLabel || 'Unknown');
        setLastUpdatedLabel(
          h.readiness?.ageMinutes != null
            ? `${h.readiness.ageMinutes} min ago`
            : 'Never confirmed'
        );
      }
      const mappedAlerts = (eRes.emergencies || []).map((em) => ({
        _id: em._id,
        id: em.emergencyId,
        emergencyType: em.emergencyType,
        severity: em.severity,
        requiredSpecialist:
          SPECIALIST_LABELS[em.requirements?.specialist] || 'General',
        icuRequired: Boolean(em.requirements?.icuRequired),
        ventilatorRequired: Boolean(em.requirements?.ventilatorRequired),
        etaMinutes: em.routeInfo?.etaMinutes ?? null,
        status: em.preAlert?.status || 'none',
        receivedAt: em.preAlert?.sentAt
          ? new Date(em.preAlert.sentAt).toLocaleTimeString()
          : '—',
      }));
      setAlerts(mappedAlerts);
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
    loadLiveHospital();
  }, [loadLiveHospital]);

  const { connected: socketConnected } = useSocket(
    {
      hospitalPreAlert: (payload) => {
        loadLiveHospital();
        setNotifications((prev) => [
          {
            id: `h-${Date.now()}`,
            tone: 'alert',
            title: `Incoming Pre-Alert: ${payload.emergency?.emergencyId}`,
            message: `${payload.emergency?.emergencyType} (${payload.emergency?.severity}). Please confirm or decline.`,
            time: 'Just now',
          },
          ...prev,
        ]);
        showToast(
          `Incoming Pre-Alert: ${payload.emergency?.emergencyId} (${payload.emergency?.emergencyType})!`,
          'warning'
        );
      },
      ambulanceAssigned: (payload) => {
        loadLiveHospital();
        setNotifications((prev) => [
          {
            id: `h-${Date.now()}`,
            tone: 'success',
            title: 'Ambulance En Route',
            message: `${payload.ambulance?.ambulanceId} dispatched for ${payload.emergency?.emergencyId}.`,
            time: 'Just now',
          },
          ...prev,
        ]);
      },
      destinationChanged: () => {
        loadLiveHospital();
      },
      ambulanceStatusUpdated: () => {
        loadLiveHospital();
      },
      emergencyCompleted: () => {
        loadLiveHospital();
      },
      hospitalAvailabilityUpdated: () => {
        loadLiveHospital();
      },
      demoReset: () => {
        loadLiveHospital();
        setNotifications((prev) => [
          {
            id: `h-${Date.now()}`,
            tone: 'info',
            title: 'Demo Environment Reset',
            message: 'Hospital resources restored to initial simulated state.',
            time: 'Just now',
          },
          ...prev,
        ]);
      },
    },
    dataMode === 'live'
  );

  const pendingCount = alerts.filter((a) => a.status === 'pending').length;

  const unknownCount = [
    resources.totalIcuBeds,
    resources.availableIcuBeds,
    resources.ventilatorsAvailable,
    resources.bloodAvailable,
    ...Object.values(specialists),
  ].filter((v) => v === null || v === undefined).length;

  const handleRespondAlert = async (alert, decision, reason = '') => {
    if (dataMode === 'live' && alert._id) {
      setBusy(true);
      try {
        const res = await emergencyAPI.respond(alert._id, decision, reason);
        await loadLiveHospital();
        setNotifications((prev) => [
          {
            id: `h-${Date.now()}`,
            tone: decision === 'accept' ? 'success' : 'alert',
            title:
              decision === 'accept'
                ? `Accepted ${alert.id}`
                : `Declined ${alert.id}`,
            message:
              decision === 'decline'
                ? `Alternative recommended: ${res.alternativeMatching?.recommended?.hospitalName || 'None eligible'}.`
                : 'Dispatcher can now confirm ambulance assignment.',
            time: 'Just now',
          },
          ...prev,
        ]);
        showToast(
          decision === 'accept'
            ? `Accepted ${alert.id} via backend API.`
            : `Declined ${alert.id}. Alternative recommendation computed.`,
          decision === 'accept' ? 'success' : 'warning'
        );
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setBusy(false);
        setDeclineTarget(null);
      }
      return;
    }

    setAlerts((prev) =>
      prev.map((a) =>
        a.id === alert.id
          ? { ...a, status: decision === 'accept' ? 'accepted' : 'declined' }
          : a
      )
    );
    showToast(
      `UI Preview: ${alert.id} marked ${decision}ed (DB offline).`,
      decision === 'accept' ? 'success' : 'warning'
    );
    setDeclineTarget(null);
  };

  const handleSaveResources = async (e) => {
    e.preventDefault();
    if (dataMode === 'live' && hospitalId) {
      setBusy(true);
      try {
        const res = await hospitalAPI.updateResources(hospitalId, {
          resources,
          specialists,
        });
        const h = res.hospital;
        setResources({ ...h.resources });
        setSpecialists({ ...h.specialists });
        setReadinessStatus(h.readinessStatus);
        setFreshness(h.readiness?.freshnessStatus || 'green');
        setFreshnessLabel(h.readiness?.freshnessLabel || 'Fresh (Confirmed)');
        setLastUpdatedLabel('Just now');

        if (res.affectedEmergencies?.length > 0) {
          showToast(
            `Saved! ${res.affectedEmergencies.length} active emergency(s) flagged for reassignment.`,
            'warning'
          );
        } else {
          showToast('Hospital resources saved to MongoDB.', 'success');
        }
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setBusy(false);
      }
      return;
    }

    setLastUpdatedLabel('Just now');
    setFreshness(unknownCount > 0 ? 'yellow' : 'green');
    showToast('UI Preview: saved locally (DB offline).', 'warning');
  };

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar
        roleLabel="Hospital Staff"
        entityLabel={`${hospitalName} (SIMULATED)`}
        items={SIDEBAR_ITEMS.map((i) =>
          i.key === 'alerts' ? { ...i, badge: pendingCount } : i
        )}
        activeKey={activeTab}
        onSelect={setActiveTab}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar
          title={`${hospitalName} — Management`}
          subtitle="Resource readiness, incoming pre-alerts & acceptance controls"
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
                ? 'Connected to live MongoDB API (SIMULATED DATA) with real-time Socket.IO pre-alerts.'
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
              {activeTab === 'alerts' && (
                <div className="space-y-6">
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <StatCard
                      label="Incoming Alerts"
                      value={pendingCount}
                      sublabel="Pending confirmation"
                      icon={BellRing}
                      accent="red"
                    />
                    <StatCard
                      label="Available ICU Beds"
                      value={
                        resources.availableIcuBeds === null
                          ? 'Unknown'
                          : resources.availableIcuBeds
                      }
                      sublabel={
                        resources.totalIcuBeds === null
                          ? 'Total unknown'
                          : `of ${resources.totalIcuBeds} total`
                      }
                      icon={BedDouble}
                      accent={resources.availableIcuBeds ? 'green' : 'amber'}
                    />
                    <StatCard
                      label="Ventilators"
                      value={
                        resources.ventilatorsAvailable === null
                          ? 'Unknown'
                          : resources.ventilatorsAvailable
                      }
                      sublabel="Available now"
                      icon={Stethoscope}
                      accent="blue"
                    />
                    <StatCard
                      label="Freshness"
                      value={freshness === 'green' ? 'Fresh' : freshness === 'red' ? 'Stale' : 'Aging'}
                      sublabel={`Updated ${lastUpdatedLabel}`}
                      icon={Clock}
                      accent={
                        freshness === 'green'
                          ? 'green'
                          : freshness === 'red'
                            ? 'red'
                            : 'amber'
                      }
                    />
                  </div>

                  <div className="space-y-4">
                    {alerts.length === 0 ? (
                      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
                        No incoming pre-alerts for {hospitalName} yet.
                      </div>
                    ) : (
                      alerts.map((alert) => (
                        <div
                          key={alert.id}
                          className={`rounded-2xl border bg-white p-5 shadow-sm ${
                            alert.status === 'pending'
                              ? 'border-amber-300'
                              : alert.status === 'accepted'
                                ? 'border-emerald-200'
                                : 'border-red-200'
                          }`}
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-navy-950">
                              {alert.id}
                            </span>
                            <h3 className="text-base font-semibold text-navy-950">
                              {alert.emergencyType}
                            </h3>
                            <StatusBadge
                              label={alert.severity}
                              variant={alert.severity === 'critical' ? 'red' : 'amber'}
                              dot
                            />
                            <StatusBadge
                              label={alert.status}
                              variant={
                                alert.status === 'accepted'
                                  ? 'green'
                                  : alert.status === 'declined'
                                    ? 'red'
                                    : 'amber'
                              }
                            />
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            Received {alert.receivedAt} • ETA:{' '}
                            <strong className="text-navy-950">
                              {alert.etaMinutes != null ? `${alert.etaMinutes} min` : '—'}
                            </strong>
                          </p>
                          <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-700">
                            <span className="rounded-lg bg-slate-100 px-3 py-1 font-medium">
                              Specialist: {alert.requiredSpecialist}
                            </span>
                            <span className="rounded-lg bg-slate-100 px-3 py-1 font-medium">
                              ICU: {alert.icuRequired ? 'Required' : 'No'}
                            </span>
                            <span className="rounded-lg bg-slate-100 px-3 py-1 font-medium">
                              Ventilator: {alert.ventilatorRequired ? 'Required' : 'No'}
                            </span>
                          </div>
                          {alert.status === 'pending' && (
                            <div className="mt-4 flex flex-wrap gap-2.5 border-t border-slate-100 pt-4">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => handleRespondAlert(alert, 'accept')}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-4 w-4" />
                                Confirm Acceptance
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setDeclineTarget(alert)}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                              >
                                <XCircle className="h-4 w-4" />
                                Decline / Capacity Unavailable
                              </button>
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {activeTab === 'resources' && (
                <form
                  onSubmit={handleSaveResources}
                  className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-semibold text-navy-950">
                        Resource Availability Management
                      </h2>
                      <p className="mt-1 text-sm text-slate-600">
                        Unknown values remain explicitly <code>null</code> and are never
                        treated as available.
                      </p>
                    </div>
                    <StatusBadge label="SIMULATED DATA" variant="amber" dot />
                  </div>

                  <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    <NullableNumberInput
                      label="Total ICU Beds"
                      value={resources.totalIcuBeds}
                      onChange={(v) => setResources({ ...resources, totalIcuBeds: v })}
                    />
                    <NullableNumberInput
                      label="Available ICU Beds"
                      value={resources.availableIcuBeds}
                      onChange={(v) => setResources({ ...resources, availableIcuBeds: v })}
                    />
                    <NullableNumberInput
                      label="Ventilators Available"
                      value={resources.ventilatorsAvailable}
                      onChange={(v) =>
                        setResources({ ...resources, ventilatorsAvailable: v })
                      }
                    />
                  </div>

                  <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                    {Object.entries(SPECIALIST_LABELS).map(([key, label]) => (
                      <NullableNumberInput
                        key={key}
                        label={label}
                        value={specialists[key]}
                        onChange={(v) => setSpecialists({ ...specialists, [key]: v })}
                      />
                    ))}
                  </div>

                  <div className="mt-6 max-w-sm rounded-xl border border-slate-200 bg-slate-50 p-4">
                    <label className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                      <Droplets className="h-3.5 w-3.5 text-red-500" />
                      Blood Availability
                    </label>
                    <select
                      value={
                        resources.bloodAvailable === null
                          ? 'unknown'
                          : resources.bloodAvailable
                            ? 'available'
                            : 'unavailable'
                      }
                      onChange={(e) => {
                        const v = e.target.value;
                        setResources({
                          ...resources,
                          bloodAvailable: v === 'unknown' ? null : v === 'available',
                        });
                      }}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                    >
                      <option value="available">Available</option>
                      <option value="unavailable">Unavailable</option>
                      <option value="unknown">Unknown / Unverified</option>
                    </select>
                  </div>

                  <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
                    <p className="text-xs text-slate-500">
                      Last updated: <strong>{lastUpdatedLabel}</strong> • Unknown fields:{' '}
                      <strong>{unknownCount}</strong>
                    </p>
                    <button
                      type="submit"
                      disabled={busy}
                      className="inline-flex items-center gap-2 rounded-lg bg-navy-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60"
                    >
                      <Save className="h-4 w-4" />
                      {busy ? 'Saving...' : 'Save Availability'}
                    </button>
                  </div>
                </form>
              )}

              {activeTab === 'status' && (
                <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                    <div className="flex items-center gap-2.5">
                      <ShieldCheck className="h-6 w-6 text-health-600" />
                      <div>
                        <h2 className="text-lg font-semibold text-navy-950">{hospitalName}</h2>
                        <p className="text-xs text-slate-500">
                          {hospitalLocation} • SIMULATED DATA
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <StatusBadge
                        label={`Readiness: ${readinessStatus}`}
                        variant={
                          readinessStatus === 'ready'
                            ? 'green'
                            : readinessStatus === 'unavailable'
                              ? 'red'
                              : 'amber'
                        }
                        dot
                      />
                      <StatusBadge
                        label={freshnessLabel}
                        variant={
                          freshness === 'green'
                            ? 'green'
                            : freshness === 'red'
                              ? 'red'
                              : 'amber'
                        }
                      />
                    </div>
                  </div>
                  <dl className="mt-6 grid gap-4 text-sm sm:grid-cols-3">
                    <div className="rounded-xl bg-slate-50 p-4">
                      <dt className="text-xs text-slate-500 uppercase">ICU Beds</dt>
                      <dd className="mt-1 text-lg font-bold text-navy-950">
                        {resources.availableIcuBeds === null
                          ? 'Unknown'
                          : `${resources.availableIcuBeds} / ${resources.totalIcuBeds ?? '?'}`}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-4">
                      <dt className="text-xs text-slate-500 uppercase">Ventilators</dt>
                      <dd className="mt-1 text-lg font-bold text-navy-950">
                        {resources.ventilatorsAvailable === null
                          ? 'Unknown'
                          : resources.ventilatorsAvailable}
                      </dd>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-4">
                      <dt className="text-xs text-slate-500 uppercase">Unknown Fields</dt>
                      <dd className="mt-1 text-lg font-bold text-navy-950">{unknownCount}</dd>
                    </div>
                  </dl>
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

      <ConfirmDialog
        open={Boolean(declineTarget)}
        title={`Decline ${declineTarget?.id || 'Pre-Alert'}?`}
        description="Declining triggers alternative hospital recommendations on the dispatcher dashboard."
        confirmLabel="Confirm Decline"
        variant="danger"
        onConfirm={() =>
          declineTarget && handleRespondAlert(declineTarget, 'decline', declineReason)
        }
        onCancel={() => setDeclineTarget(null)}
      >
        <label className="mb-1 block text-xs font-medium text-slate-700">Reason</label>
        <input
          type="text"
          value={declineReason}
          onChange={(e) => setDeclineReason(e.target.value)}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
      </ConfirmDialog>
    </div>
  );
}

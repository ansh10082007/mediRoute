import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertCircle,
  Ambulance,
  Building2,
  CheckCircle2,
  ClipboardPlus,
  Clock,
  Info,
  LayoutDashboard,
  Map as MapIcon,
  Play,
  RefreshCcw,
  RotateCcw,
  Send,
  ShieldAlert,
  TrafficCone,
} from 'lucide-react';
import Navbar from '../components/Navbar.jsx';
import Sidebar from '../components/Sidebar.jsx';
import StatCard from '../components/StatCard.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import MapView from '../components/MapView.jsx';
import NotificationPanel from '../components/NotificationPanel.jsx';
import ConfirmDialog from '../components/ConfirmDialog.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { useSocket } from '../hooks/useSocket.js';
import {
  ambulanceAPI,
  emergencyAPI,
  hospitalAPI,
  simulationAPI,
} from '../services/api.js';
import {
  ALT_ROUTE_COORDS,
  EMERGENCY_TYPES,
  INITIAL_AMBULANCES,
  INITIAL_EMERGENCIES,
  INITIAL_HOSPITALS,
  INITIAL_TRAFFIC,
  MUMBAI_PRESET_LOCATIONS,
  PRIMARY_ROUTE_COORDS,
  SPECIALIST_BY_TYPE,
  SPECIALIST_LABELS,
} from '../data/previewData.js';

const SIDEBAR_ITEMS = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard },
  { key: 'map', label: 'Mumbai Map', icon: MapIcon },
  { key: 'register', label: 'Register Emergency', icon: ClipboardPlus },
  { key: 'recommendations', label: 'Recommendations', icon: Building2 },
  { key: 'emergencies', label: 'Active Emergencies', icon: Activity },
  { key: 'traffic', label: 'Traffic & Roads', icon: TrafficCone },
  { key: 'simulation', label: 'Simulation & Reset', icon: Play },
];

const DEMO_SCENARIO_STEPS = [
  'Register cardiac emergency in Andheri East',
  'Filter & rank eligible hospitals (CityCare #1)',
  'Send advance pre-alert to CityCare Hospital',
  'CityCare confirms acceptance',
  'Assign AMB-101 and confirm destination',
  'Simulate CityCare ICU dropping to 0 (unavailable)',
  'Re-run matching & surface alternative hospital',
  'Confirm reassignment & notify ambulance crew',
];

const FRESHNESS_META = {
  green: { label: 'Fresh (Confirmed)', variant: 'green' },
  yellow: { label: 'Aging', variant: 'amber' },
  red: { label: 'Stale — Verify', variant: 'red' },
  unknown: { label: 'Unknown', variant: 'unknown' },
};

function normalizeHospital(h) {
  return {
    id: h._id || h.id,
    code: h.code || h.id,
    name: h.name,
    area: h.area,
    location: h.location,
    coordinates: h.coordinates,
    resources: h.resources || {},
    specialists: h.specialists || {},
    readinessStatus: h.readinessStatus || 'unknown',
    verificationStatus: h.verificationStatus || 'unverified',
    freshness: h.readiness?.freshnessStatus || h.freshness || 'unknown',
    confidence: h.readiness?.readinessConfidence ?? h.confidence ?? 0,
    lastUpdatedLabel: h.readiness?.ageMinutes != null
      ? `${h.readiness.ageMinutes} min ago`
      : h.lastUpdatedLabel || 'Unknown',
    distanceKm: h.distanceKm ?? null,
    etaMinutes: h.etaMinutes ?? null,
    dataSource: h.dataSource || 'SIMULATED DATA',
  };
}

function normalizeAmbulance(a) {
  return {
    id: a._id || a.id,
    code: a.ambulanceId || a.id,
    vehicleNumber: a.vehicleNumber,
    crewName: a.crewName,
    location: a.location,
    status: a.status,
    assignedEmergencyId: a.assignedEmergency?.emergencyId || a.assignedEmergencyId || null,
  };
}

function normalizeEmergency(e) {
  const assignedHosp = e.assignedHospital;
  const assignedAmb = e.assignedAmbulance;
  const preAlertHosp = e.preAlert?.hospitalId;
  return {
    _id: e._id || null,
    emergencyId: e.emergencyId,
    emergencyType: e.emergencyType,
    severity: e.severity,
    location: e.location,
    requirements: e.requirements || {},
    assignedAmbulanceId: assignedAmb?._id || assignedAmb || e.assignedAmbulanceId || null,
    assignedAmbulanceCode: assignedAmb?.ambulanceId || e.assignedAmbulanceId || null,
    assignedHospitalId: assignedHosp?._id || assignedHosp || e.assignedHospitalId || null,
    assignedHospitalName: assignedHosp?.name || null,
    preAlertHospitalId: preAlertHosp?._id || preAlertHosp || null,
    hospitalAcceptance: e.preAlert?.status || e.hospitalAcceptance || 'none',
    recommendedHospitals: e.recommendedHospitals || [],
    routeInfo: e.routeInfo || null,
    status: e.status,
    etaMinutes: e.routeInfo?.etaMinutes ?? e.etaMinutes ?? null,
    createdAt: e.createdAt || 'Just now',
  };
}

function evaluateHospitalsLocal(hospitals, requirements, declinedIds = []) {
  const results = hospitals.map((h) => {
    const exclusionReasons = [];
    const unknownFields = [];
    const reasons = [];

    if (h.readinessStatus === 'unavailable') {
      exclusionReasons.push('Hospital marked unavailable.');
    }
    if (requirements.icuRequired) {
      if (h.resources.availableIcuBeds === null) {
        unknownFields.push('ICU beds');
        exclusionReasons.push('ICU availability is unknown (not treated as available).');
      } else if (h.resources.availableIcuBeds < 1) {
        exclusionReasons.push('0 ICU beds available.');
      } else {
        reasons.push(`${h.resources.availableIcuBeds} ICU beds verified available.`);
      }
    }
    if (requirements.ventilatorRequired) {
      if (h.resources.ventilatorsAvailable === null) {
        unknownFields.push('Ventilators');
        exclusionReasons.push('Ventilator availability is unknown.');
      } else if (h.resources.ventilatorsAvailable < 1) {
        exclusionReasons.push('0 ventilators available.');
      } else {
        reasons.push(`${h.resources.ventilatorsAvailable} ventilators available.`);
      }
    }
    if (requirements.bloodRequired) {
      if (h.resources.bloodAvailable === null) {
        unknownFields.push('Blood stock');
        exclusionReasons.push('Blood availability is unknown.');
      } else if (h.resources.bloodAvailable === false) {
        exclusionReasons.push('Blood stock unavailable.');
      } else {
        reasons.push('Blood bank available.');
      }
    }
    if (requirements.specialist && requirements.specialist !== 'none') {
      const count = h.specialists[requirements.specialist];
      const specLabel = SPECIALIST_LABELS[requirements.specialist] || requirements.specialist;
      if (count === null) {
        unknownFields.push(specLabel);
        exclusionReasons.push(`${specLabel} duty status is unknown.`);
      } else if (count < 1) {
        exclusionReasons.push(`No ${specLabel.toLowerCase()} on duty.`);
      } else {
        reasons.push(`${count} ${specLabel.toLowerCase()} on duty.`);
      }
    }

    const declined = declinedIds.includes(h.id);
    if (declined) exclusionReasons.push('Hospital declined capacity.');

    const eligible = exclusionReasons.length === 0;
    const eta = h.etaMinutes ?? 15;
    const etaScore = Math.max(0, 100 - eta * 1.8);
    const buffer =
      (h.resources.availableIcuBeds || 0) * 6 + (h.resources.ventilatorsAvailable || 0) * 4;
    const totalScore = eligible
      ? Math.round(h.confidence * 0.4 + etaScore * 0.4 + Math.min(100, buffer) * 0.2)
      : null;

    if (eligible && h.freshness === 'green') {
      reasons.push(`Confirmed ${h.lastUpdatedLabel}.`);
    }
    return {
      hospitalId: h.id,
      hospitalName: h.name,
      area: h.area,
      location: h.location,
      eligible,
      recommendationStatus: declined
        ? 'declined'
        : eligible
          ? 'alternative'
          : 'ineligible',
      totalScore,
      readinessConfidence: h.confidence,
      freshnessStatus: h.freshness,
      distanceKm: h.distanceKm ?? 5.0,
      etaMinutes: eta,
      reasons,
      exclusionReasons,
      unknownFields,
      hospital: h,
    };
  });

  const top = results
    .filter((r) => r.eligible)
    .sort((a, b) => (b.totalScore || 0) - (a.totalScore || 0))[0];

  return results
    .map((r) => ({
      ...r,
      recommendationStatus:
        top && r.hospitalId === top.hospitalId ? 'recommended' : r.recommendationStatus,
    }))
    .sort((a, b) => {
      const order = { recommended: 0, alternative: 1, declined: 2, ineligible: 3 };
      if (order[a.recommendationStatus] !== order[b.recommendationStatus]) {
        return order[a.recommendationStatus] - order[b.recommendationStatus];
      }
      return (b.totalScore || 0) - (a.totalScore || 0);
    });
}

export default function DispatcherDashboard() {
  const { showToast } = useToast();

  const [activeTab, setActiveTab] = useState('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [dataMode, setDataMode] = useState('loading'); // 'live' | 'preview' | 'loading'
  const [dataError, setDataError] = useState(null);
  const [busy, setBusy] = useState(false);

  const [hospitals, setHospitals] = useState(INITIAL_HOSPITALS.map(normalizeHospital));
  const [ambulances, setAmbulances] = useState(INITIAL_AMBULANCES.map(normalizeAmbulance));
  const [emergencies, setEmergencies] = useState(INITIAL_EMERGENCIES.map(normalizeEmergency));
  const [traffic, setTraffic] = useState(INITIAL_TRAFFIC);
  const [selectedEmergencyId, setSelectedEmergencyId] = useState('EMR-1001');
  const [selectedAmbForAssign, setSelectedAmbForAssign] = useState('AMB-101');
  const [selectedUnavailableHosp, setSelectedUnavailableHosp] = useState(INITIAL_HOSPITALS[0].id);
  const [demoStep, setDemoStep] = useState(0);
  const [autoPlay, setAutoPlay] = useState(false);
  const [demoEmergencyDbId, setDemoEmergencyDbId] = useState(null);
  const [notifications, setNotifications] = useState([]);

  const [form, setForm] = useState({
    presetIdx: '0',
    address: MUMBAI_PRESET_LOCATIONS[0].label,
    area: MUMBAI_PRESET_LOCATIONS[0].area,
    lat: String(MUMBAI_PRESET_LOCATIONS[0].lat),
    lng: String(MUMBAI_PRESET_LOCATIONS[0].lng),
    emergencyType: 'Cardiac emergency',
    severity: 'critical',
    specialist: 'cardiologist',
    icuRequired: true,
    ventilatorRequired: true,
    bloodRequired: false,
    bloodGroup: 'O_neg',
  });

  const addNotif = useCallback((title, message, tone = 'info') => {
    setNotifications((prev) => [
      { id: `n-${Date.now()}-${Math.random()}`, title, message, tone, time: 'Just now' },
      ...prev,
    ]);
  }, []);

  const loadLiveData = useCallback(async () => {
    try {
      const [hRes, aRes, eRes, tRes] = await Promise.all([
        hospitalAPI.list(),
        ambulanceAPI.list(),
        emergencyAPI.list(),
        simulationAPI.getTraffic(),
      ]);
      const normH = (hRes.hospitals || []).map(normalizeHospital);
      const normA = (aRes.ambulances || []).map(normalizeAmbulance);
      const normE = (eRes.emergencies || []).map(normalizeEmergency);
      setHospitals(normH);
      setAmbulances(normA);
      setEmergencies(normE);
      if (tRes.conditions) {
        setTraffic(
          tRes.conditions.map((c) => ({
            ...c,
            center: c.coordinates?.[0] || null,
          }))
        );
      }
      if (normH.length > 0) {
        setSelectedUnavailableHosp((prev) =>
          normH.some((h) => h.id === prev)
            ? prev
            : (normH.find((h) => h.code === 'HOSP-CITYCARE') || normH[0]).id
        );
      }
      if (normA.length > 0) {
        setSelectedAmbForAssign((prev) =>
          normA.some((a) => a.id === prev) ? prev : normA[0].id
        );
      }
      if (normE.length > 0) {
        setSelectedEmergencyId((prev) =>
          normE.some((e) => e.emergencyId === prev) ? prev : normE[0].emergencyId
        );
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
    loadLiveData();
  }, [loadLiveData]);

  // Real-time Socket.IO sync (no manual refresh needed)
  const { connected: socketConnected } = useSocket(
    {
      hospitalAvailabilityUpdated: (payload) => {
        loadLiveData();
        const affected = payload?.affectedEmergencies?.length || 0;
        addNotif(
          'Hospital availability updated',
          affected > 0
            ? `${payload.hospital?.name} updated — ${affected} active emergency(s) require reassignment!`
            : `${payload.hospital?.name} resource availability refreshed.`,
          affected > 0 ? 'alert' : 'info'
        );
        showToast(
          affected > 0
            ? `Alert: ${payload.hospital?.name} lost capacity. Reassignment required!`
            : `${payload.hospital?.name} updated availability.`,
          affected > 0 ? 'warning' : 'info'
        );
      },
      emergencyCreated: (payload) => {
        loadLiveData();
        addNotif(
          `Emergency created: ${payload.emergency?.emergencyId}`,
          `Recommended: ${payload.recommendedHospital || 'None eligible'}.`,
          'info'
        );
      },
      hospitalAccepted: (payload) => {
        loadLiveData();
        addNotif(
          `Hospital accepted: ${payload.hospitalName}`,
          `Pre-alert confirmed for ${payload.emergency?.emergencyId}. You can now assign an ambulance.`,
          'success'
        );
        showToast(`${payload.hospitalName} accepted ${payload.emergency?.emergencyId}!`, 'success');
      },
      hospitalDeclined: (payload) => {
        loadLiveData();
        addNotif(
          `Hospital declined: ${payload.hospitalName}`,
          `Next eligible alternative: ${payload.nextRecommended || 'None'}.`,
          'alert'
        );
        showToast(
          `${payload.hospitalName} declined! Alternative: ${payload.nextRecommended || 'None'}.`,
          'warning'
        );
      },
      ambulanceAssigned: (payload) => {
        loadLiveData();
        addNotif(
          `Ambulance ${payload.ambulance?.ambulanceId} assigned`,
          `Dispatched for ${payload.emergency?.emergencyId} → ${payload.hospital?.name}.`,
          'success'
        );
      },
      destinationChanged: (payload) => {
        loadLiveData();
        addNotif(
          `Destination reassigned`,
          `${payload.ambulance?.ambulanceId} rerouted to ${payload.newHospital?.name}.`,
          'alert'
        );
      },
      ambulanceStatusUpdated: (payload) => {
        loadLiveData();
        addNotif(
          `Ambulance ${payload.ambulance?.ambulanceId}`,
          `Status changed to ${(payload.ambulance?.status || '').replace(/_/g, ' ')}.`,
          'info'
        );
      },
      emergencyCompleted: (payload) => {
        loadLiveData();
        addNotif(
          `Emergency completed`,
          `${payload.emergency?.emergencyId} completed by ${payload.ambulance?.ambulanceId}.`,
          'success'
        );
      },
      trafficUpdated: (payload) => {
        loadLiveData();
        addNotif(
          'Simulated traffic updated',
          `Recalculated ${payload.updatedEmergencies?.length || 0} active route(s).`,
          'info'
        );
      },
      demoReset: () => {
        loadLiveData();
        setDemoStep(0);
        setAutoPlay(false);
        setDemoEmergencyDbId(null);
        addNotif('Demo environment reset', 'All simulated datasets restored.', 'success');
      },
    },
    dataMode === 'live'
  );

  const activeEmergency = useMemo(
    () =>
      emergencies.find((e) => e.emergencyId === selectedEmergencyId) ||
      emergencies.find((e) => e.status !== 'completed') ||
      emergencies[0] ||
      null,
    [emergencies, selectedEmergencyId]
  );

  const recommendations = useMemo(() => {
    if (!activeEmergency) return [];
    if (dataMode === 'live' && activeEmergency.recommendedHospitals?.length > 0) {
      const hospById = new Map(hospitals.map((h) => [h.id?.toString(), h]));
      return activeEmergency.recommendedHospitals.map((r) => ({
        ...r,
        hospital: hospById.get(r.hospitalId?.toString()) || {
          id: r.hospitalId,
          name: r.hospitalName,
          area: r.area,
          location: r.area,
          resources: {},
          specialists: {},
          lastUpdatedLabel: 'See hospital record',
        },
      }));
    }
    return evaluateHospitalsLocal(hospitals, activeEmergency.requirements);
  }, [activeEmergency, dataMode, hospitals]);

  const stats = useMemo(
    () => ({
      active: emergencies.filter((e) => e.status !== 'completed').length,
      availableAmb: ambulances.filter((a) => a.status === 'available').length,
      readyHospitals: hospitals.filter((h) => h.readinessStatus === 'ready').length,
      pendingConfirm: emergencies.filter((e) => e.hospitalAcceptance === 'pending').length,
      completed: emergencies.filter((e) => e.status === 'completed').length,
    }),
    [emergencies, ambulances, hospitals]
  );

  const handlePresetChange = (idxStr) => {
    const preset = MUMBAI_PRESET_LOCATIONS[Number(idxStr)];
    if (!preset) return;
    setForm((prev) => ({
      ...prev,
      presetIdx: idxStr,
      address: preset.label,
      area: preset.area,
      lat: String(preset.lat),
      lng: String(preset.lng),
    }));
  };

  const handleTypeChange = (type) => {
    setForm((prev) => ({
      ...prev,
      emergencyType: type,
      specialist: SPECIALIST_BY_TYPE[type] || 'none',
    }));
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    if (dataMode === 'live') {
      setBusy(true);
      try {
        const res = await emergencyAPI.create({
          location: {
            address: form.address,
            area: form.area,
            lat: Number(form.lat),
            lng: Number(form.lng),
          },
          emergencyType: form.emergencyType,
          severity: form.severity,
          requirements: {
            specialist: form.specialist,
            icuRequired: form.icuRequired,
            ventilatorRequired: form.ventilatorRequired,
            bloodRequired: form.bloodRequired,
            bloodGroup: form.bloodRequired ? form.bloodGroup : null,
          },
        });
        const created = normalizeEmergency(res.emergency);
        setEmergencies((prev) => [created, ...prev]);
        setSelectedEmergencyId(created.emergencyId);
        setActiveTab('recommendations');
        addNotif(
          `Emergency ${created.emergencyId} registered`,
          `Recommended: ${res.matching?.recommended?.hospitalName || 'None eligible'}.`,
          'alert'
        );
        showToast(
          `Emergency ${created.emergencyId} saved & matched via backend engine.`,
          'success'
        );
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setBusy(false);
      }
      return;
    }

    // Local preview mode (DB offline)
    const newId = `EMR-${1001 + emergencies.length}`;
    const created = normalizeEmergency({
      emergencyId: newId,
      emergencyType: form.emergencyType,
      severity: form.severity,
      location: {
        address: form.address,
        area: form.area,
        lat: Number(form.lat) || 19.1155,
        lng: Number(form.lng) || 72.8615,
      },
      requirements: {
        specialist: form.specialist,
        icuRequired: form.icuRequired,
        ventilatorRequired: form.ventilatorRequired,
        bloodRequired: form.bloodRequired,
        bloodGroup: form.bloodRequired ? form.bloodGroup : null,
      },
      status: 'pending_matching',
      createdAt: 'Just now',
    });
    setEmergencies((prev) => [created, ...prev]);
    setSelectedEmergencyId(newId);
    setActiveTab('recommendations');
    showToast(`UI Preview: ${newId} created locally (DB not connected).`, 'warning');
  };

  const handleRefreshMatching = async () => {
    if (!activeEmergency) return;
    if (dataMode === 'live' && activeEmergency._id) {
      setBusy(true);
      try {
        const res = await emergencyAPI.recommend(activeEmergency._id);
        const updated = normalizeEmergency(res.emergency);
        setEmergencies((prev) =>
          prev.map((e) => (e.emergencyId === updated.emergencyId ? updated : e))
        );
        showToast('Matching refreshed from live MongoDB hospital & traffic data.', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setBusy(false);
      }
    } else {
      showToast('DB offline — showing local UI preview ranking.', 'info');
    }
  };

  const handleSendPreAlert = async (rec) => {
    if (!activeEmergency) return;
    if (dataMode === 'live' && activeEmergency._id) {
      setBusy(true);
      try {
        const res = await emergencyAPI.sendPreAlert(activeEmergency._id, rec.hospitalId);
        const updated = normalizeEmergency(res.emergency);
        setEmergencies((prev) =>
          prev.map((e) => (e.emergencyId === updated.emergencyId ? updated : e))
        );
        addNotif(
          `Pre-alert sent to ${rec.hospitalName}`,
          `Awaiting confirmation for ${activeEmergency.emergencyId}.`,
          'info'
        );
        showToast(`Pre-alert sent to ${rec.hospitalName}.`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setBusy(false);
      }
      return;
    }

    setEmergencies((prev) =>
      prev.map((e) =>
        e.emergencyId === activeEmergency.emergencyId
          ? {
              ...e,
              assignedHospitalId: rec.hospitalId,
              hospitalAcceptance: 'pending',
              status: 'pre_alert_sent',
              etaMinutes: rec.etaMinutes,
            }
          : e
      )
    );
    showToast(`UI Preview: Pre-alert sent to ${rec.hospitalName}.`, 'warning');
  };

  const handleAssignAmbulance = async (rec) => {
    if (!activeEmergency) return;
    if (dataMode === 'live' && activeEmergency._id) {
      setBusy(true);
      try {
        await emergencyAPI.assign(activeEmergency._id, selectedAmbForAssign, rec.hospitalId);
        await loadLiveData();
        addNotif(
          'Ambulance assigned',
          `Assigned unit dispatched to ${rec.hospitalName}.`,
          'success'
        );
        showToast(`Ambulance assigned & confirmed for ${rec.hospitalName}.`, 'success');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setBusy(false);
      }
      return;
    }

    setEmergencies((prev) =>
      prev.map((e) =>
        e.emergencyId === activeEmergency.emergencyId
          ? {
              ...e,
              assignedAmbulanceId: selectedAmbForAssign,
              assignedHospitalId: rec.hospitalId,
              status: 'ambulance_assigned',
              etaMinutes: rec.etaMinutes,
            }
          : e
      )
    );
    showToast(`UI Preview: ${selectedAmbForAssign} assigned locally.`, 'warning');
  };

  const handleTrafficChange = async (corridorId, status) => {
    if (dataMode === 'live') {
      setBusy(true);
      try {
        const res = await simulationAPI.updateTraffic({ corridorId, status });
        if (res.conditions) {
          setTraffic(
            res.conditions.map((c) => ({ ...c, center: c.coordinates?.[0] || null }))
          );
        }
        await loadLiveData();
        showToast(
          `Simulated ${corridorId} set to ${status}. Recalculated ${res.updatedEmergencies?.length || 0} active emergency route(s).`,
          'success'
        );
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setBusy(false);
      }
      return;
    }

    setTraffic((prev) =>
      prev.map((c) =>
        c.corridorId === corridorId
          ? {
              ...c,
              status,
              note:
                status === 'closed'
                  ? 'Simulated waterlogging / road closure. Detour advised.'
                  : `Simulated ${status} traffic condition.`,
            }
          : c
      )
    );
    showToast(
      `UI Preview: ${corridorId} set to ${status} (DB offline).`,
      'warning'
    );
  };

  const handleSimulateUnavailable = async () => {
    const targetHosp =
      hospitals.find((h) => h.id === selectedUnavailableHosp) ||
      hospitals.find((h) => h.code === 'HOSP-CITYCARE') ||
      hospitals[0];
    if (!targetHosp) return;

    if (dataMode === 'live') {
      setBusy(true);
      try {
        const res = await simulationAPI.simulateUnavailable({
          hospitalId: targetHosp.id,
        });
        await loadLiveData();
        const count = res.affectedEmergencies?.length || 0;
        addNotif(
          `Simulated unavailability: ${targetHosp.name}`,
          count > 0
            ? `${count} active emergency(s) flagged for reassignment with alternative recommendations.`
            : 'Hospital marked unavailable (0 ICU beds).',
          'alert'
        );
        showToast(
          count > 0
            ? `${targetHosp.name} unavailable — ${count} emergency(s) flagged for reassignment!`
            : `${targetHosp.name} marked unavailable in MongoDB.`,
          'warning'
        );
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setBusy(false);
      }
      return;
    }

    setHospitals((prev) =>
      prev.map((h) =>
        h.id === targetHosp.id
          ? {
              ...h,
              readinessStatus: 'unavailable',
              confidence: 0,
              resources: { ...h.resources, availableIcuBeds: 0 },
            }
          : h
      )
    );
    addNotif(
      `Simulated unavailability (UI Preview): ${targetHosp.name}`,
      'Marked unavailable locally — alternative hospitals recalculated.',
      'alert'
    );
    showToast(
      `UI Preview: ${targetHosp.name} marked unavailable locally (DB offline).`,
      'warning'
    );
  };

  const handleRunScenarioStep = useCallback(async () => {
    const next = Math.min(demoStep + 1, DEMO_SCENARIO_STEPS.length);
    if (dataMode === 'live') {
      setBusy(true);
      try {
        const res = await simulationAPI.run({
          step: next,
          emergencyId: demoEmergencyDbId,
        });
        if (res.emergency?._id) setDemoEmergencyDbId(res.emergency._id);
        setDemoStep(next);
        await loadLiveData();
        showToast(
          `Step ${next}/${DEMO_SCENARIO_STEPS.length}: ${DEMO_SCENARIO_STEPS[next - 1]}`,
          'success'
        );
      } catch (err) {
        showToast(err.message, 'error');
        setAutoPlay(false);
      } finally {
        setBusy(false);
      }
      return;
    }

    if (next === 4) {
      setEmergencies((prev) =>
        prev.map((e) =>
          e.emergencyId === 'EMR-1001'
            ? { ...e, hospitalAcceptance: 'accepted', status: 'accepted' }
            : e
        )
      );
    } else if (next === 5) {
      setEmergencies((prev) =>
        prev.map((e) =>
          e.emergencyId === 'EMR-1001' ? { ...e, status: 'ambulance_assigned' } : e
        )
      );
    } else if (next === 6) {
      setHospitals((prev) =>
        prev.map((h) =>
          h.code === 'HOSP-CITYCARE' || h.id === 'HOSP-CITYCARE'
            ? {
                ...h,
                readinessStatus: 'unavailable',
                confidence: 0,
                resources: { ...h.resources, availableIcuBeds: 0 },
              }
            : h
        )
      );
      setEmergencies((prev) =>
        prev.map((e) =>
          e.emergencyId === 'EMR-1001' ? { ...e, status: 'reassignment_required' } : e
        )
      );
    } else if (next === 8) {
      setEmergencies((prev) =>
        prev.map((e) =>
          e.emergencyId === 'EMR-1001'
            ? {
                ...e,
                assignedHospitalId: 'HOSP-LAKEFRONT',
                assignedHospitalName: 'Lakefront LifeSciences Hospital',
                status: 'ambulance_assigned',
              }
            : e
        )
      );
    }
    setDemoStep(next);
    addNotif(`Demo Step ${next} (UI Preview)`, DEMO_SCENARIO_STEPS[next - 1], next === 6 ? 'alert' : 'info');
    showToast(`UI Preview Step ${next}/${DEMO_SCENARIO_STEPS.length}: ${DEMO_SCENARIO_STEPS[next - 1]}`, 'info');
  }, [addNotif, dataMode, demoEmergencyDbId, demoStep, loadLiveData, showToast]);

  // Optional auto-play timer for demo scenario
  useEffect(() => {
    if (!autoPlay) return undefined;
    if (demoStep >= DEMO_SCENARIO_STEPS.length) {
      setAutoPlay(false);
      return undefined;
    }
    const timer = setTimeout(() => {
      handleRunScenarioStep();
    }, 1800);
    return () => clearTimeout(timer);
  }, [autoPlay, demoStep, handleRunScenarioStep]);

  const handleResetDemo = async () => {
    setResetOpen(false);
    setAutoPlay(false);
    if (dataMode === 'live') {
      setBusy(true);
      try {
        await simulationAPI.reset();
        setDemoStep(0);
        setDemoEmergencyDbId(null);
        await loadLiveData();
        showToast('Demo environment reset in MongoDB (demo user accounts preserved).', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setBusy(false);
      }
      return;
    }

    setHospitals(INITIAL_HOSPITALS.map(normalizeHospital));
    setAmbulances(INITIAL_AMBULANCES.map(normalizeAmbulance));
    setEmergencies(INITIAL_EMERGENCIES.map(normalizeEmergency));
    setTraffic(INITIAL_TRAFFIC);
    setDemoStep(0);
    showToast('UI preview dataset reset locally.', 'info');
  };

  const primaryRoute = activeEmergency?.routeInfo?.geometry || PRIMARY_ROUTE_COORDS;
  const altRoute = activeEmergency?.routeInfo?.altGeometry || ALT_ROUTE_COORDS;

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar
        roleLabel="Emergency Dispatch"
        entityLabel="Central Dispatch Control"
        items={SIDEBAR_ITEMS.map((i) =>
          i.key === 'emergencies' ? { ...i, badge: stats.active } : i
        )}
        activeKey={activeTab}
        onSelect={setActiveTab}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <Navbar
          title="Dispatcher Control Panel"
          subtitle="Emergency routing, hospital readiness matching & Mumbai coordination"
          unreadCount={notifications.length}
          onToggleNotifications={() => setNotifOpen((v) => !v)}
          onToggleSidebar={() => setSidebarOpen(true)}
          showPreviewBadge={false}
        />

        <main className="flex-1 p-4 sm:p-6">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
            <span className="flex items-center gap-2">
              <Info className="h-4 w-4 shrink-0 text-amber-700" />
              {dataMode === 'live' ? (
                <span>
                  <strong>Connected to Live Backend API</strong> — All records are{' '}
                  <strong>SIMULATED DATA</strong> stored in MongoDB Atlas with real-time
                  Socket.IO synchronization.
                </span>
              ) : (
                <span>
                  <strong>Showing Local UI Preview:</strong>{' '}
                  {dataError ||
                    'Could not load live data from the backend API. Check Vercel VITE_API_URL, Render env vars (MONGODB_URI, JWT_SECRET, FRONTEND_URL), or cross-origin cookie settings.'}
                </span>
              )}
            </span>
            <div className="flex items-center gap-2">
              {dataMode === 'live' && (
                <StatusBadge
                  label={socketConnected ? 'Socket.IO Live' : 'Socket Reconnecting'}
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
              {activeTab === 'overview' && (
                <div className="space-y-6">
                  <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                    <StatCard
                      label="Active Emergencies"
                      value={stats.active}
                      sublabel="Ongoing coordination"
                      icon={AlertCircle}
                      accent="red"
                    />
                    <StatCard
                      label="Available Ambulances"
                      value={stats.availableAmb}
                      sublabel={`of ${ambulances.length} fleet units`}
                      icon={Ambulance}
                      accent="navy"
                    />
                    <StatCard
                      label="Hospitals Ready"
                      value={stats.readyHospitals}
                      sublabel={`of ${hospitals.length} simulated`}
                      icon={Building2}
                      accent="green"
                    />
                    <StatCard
                      label="Pending Confirmations"
                      value={stats.pendingConfirm}
                      sublabel="Awaiting pre-alert reply"
                      icon={Clock}
                      accent="amber"
                    />
                    <StatCard
                      label="Completed"
                      value={stats.completed}
                      sublabel="Simulated records"
                      icon={CheckCircle2}
                      accent="blue"
                    />
                  </div>
                  <div className="grid gap-6 lg:grid-cols-12">
                    <div className="lg:col-span-8">
                      <MapView
                        hospitals={hospitals}
                        ambulances={ambulances.map((a) => ({ ...a, id: a.code }))}
                        emergency={activeEmergency}
                        primaryRoute={primaryRoute}
                        altRoute={altRoute}
                        trafficCorridors={traffic}
                        routeMeta={activeEmergency?.routeInfo}
                        heightClass="h-[360px]"
                      />
                    </div>
                    <div className="lg:col-span-4">
                      <NotificationPanel
                        notifications={notifications}
                        subtitle={
                          socketConnected
                            ? 'Live Socket.IO feed active'
                            : 'Updates automatically when MongoDB & Socket.IO connect'
                        }
                      />
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'map' && (
                <MapView
                  hospitals={hospitals}
                  ambulances={ambulances.map((a) => ({ ...a, id: a.code }))}
                  emergency={activeEmergency}
                  primaryRoute={primaryRoute}
                  altRoute={altRoute}
                  trafficCorridors={traffic}
                  routeMeta={activeEmergency?.routeInfo}
                  heightClass="h-[540px]"
                />
              )}

              {activeTab === 'register' && (
                <div className="mx-auto max-w-3xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
                  <h2 className="text-lg font-semibold text-navy-950">Register Emergency</h2>
                  <p className="mt-1 text-sm text-slate-600">
                    Clinical eligibility always takes priority over geographical proximity.
                  </p>
                  <form onSubmit={handleRegisterSubmit} className="mt-6 space-y-5">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1.5 block text-sm font-medium text-slate-700">
                          Preset Mumbai Location
                        </label>
                        <select
                          value={form.presetIdx}
                          onChange={(e) => handlePresetChange(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                          {MUMBAI_PRESET_LOCATIONS.map((loc, idx) => (
                            <option key={loc.label} value={String(idx)}>
                              {loc.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1.5 block text-sm font-medium text-slate-700">
                          Patient Pickup Address
                        </label>
                        <input
                          type="text"
                          required
                          value={form.address}
                          onChange={(e) => setForm({ ...form, address: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-3">
                      <div>
                        <label className="mb-1.5 block text-sm font-medium text-slate-700">
                          Emergency Type
                        </label>
                        <select
                          value={form.emergencyType}
                          onChange={(e) => handleTypeChange(e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                          {EMERGENCY_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="mb-1.5 block text-sm font-medium text-slate-700">
                          Severity
                        </label>
                        <select
                          value={form.severity}
                          onChange={(e) => setForm({ ...form, severity: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                          <option value="critical">Critical</option>
                          <option value="high">High</option>
                          <option value="moderate">Moderate</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1.5 block text-sm font-medium text-slate-700">
                          Required Specialist
                        </label>
                        <select
                          value={form.specialist}
                          onChange={(e) => setForm({ ...form, specialist: e.target.value })}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                          {Object.entries(SPECIALIST_LABELS).map(([k, v]) => (
                            <option key={k} value={k}>
                              {v}
                            </option>
                          ))}
                          <option value="none">None / General</option>
                        </select>
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                      <p className="mb-3 text-xs font-semibold tracking-wider text-slate-500 uppercase">
                        Essential Resource Requirements
                      </p>
                      <div className="flex flex-wrap gap-6 text-sm text-slate-700">
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={form.icuRequired}
                            onChange={(e) => setForm({ ...form, icuRequired: e.target.checked })}
                          />
                          ICU Bed Required
                        </label>
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={form.ventilatorRequired}
                            onChange={(e) =>
                              setForm({ ...form, ventilatorRequired: e.target.checked })
                            }
                          />
                          Ventilator Required
                        </label>
                        <label className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={form.bloodRequired}
                            onChange={(e) =>
                              setForm({ ...form, bloodRequired: e.target.checked })
                            }
                          />
                          Blood Required
                        </label>
                      </div>
                      {form.bloodRequired && (
                        <div className="mt-3 max-w-xs">
                          <label className="mb-1 block text-xs font-medium text-slate-600">
                            Blood Group
                          </label>
                          <select
                            value={form.bloodGroup}
                            onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}
                            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm"
                          >
                            <option value="O_neg">O-</option>
                            <option value="O_pos">O+</option>
                            <option value="A_pos">A+</option>
                            <option value="B_pos">B+</option>
                            <option value="AB_pos">AB+</option>
                          </select>
                        </div>
                      )}
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={busy}
                        className="inline-flex items-center gap-2 rounded-lg bg-navy-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-800 disabled:opacity-60"
                      >
                        <ClipboardPlus className="h-4 w-4" />
                        {busy ? 'Matching...' : 'Register & Find Eligible Hospitals'}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {activeTab === 'recommendations' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
                    <div>
                      <p className="text-xs font-semibold text-slate-500 uppercase">
                        Matching For
                      </p>
                      <h2 className="text-base font-semibold text-navy-950">
                        {activeEmergency
                          ? `${activeEmergency.emergencyId} — ${activeEmergency.emergencyType} (${activeEmergency.location?.address})`
                          : 'No emergency selected'}
                      </h2>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <select
                        value={selectedAmbForAssign}
                        onChange={(e) => setSelectedAmbForAssign(e.target.value)}
                        className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium"
                      >
                        {ambulances.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.code} ({a.status})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        onClick={handleRefreshMatching}
                        disabled={busy}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <RefreshCcw className="h-3.5 w-3.5" />
                        Re-run Matching
                      </button>
                    </div>
                  </div>

                  <div className="space-y-4">
                    {recommendations.map((rec) => {
                      const h = rec.hospital || {};
                      const freshMeta =
                        FRESHNESS_META[rec.freshnessStatus] || FRESHNESS_META.unknown;
                      const isAccepted =
                        activeEmergency?.preAlertHospitalId === rec.hospitalId &&
                        activeEmergency?.hospitalAcceptance === 'accepted';
                      const isPending =
                        activeEmergency?.preAlertHospitalId === rec.hospitalId &&
                        activeEmergency?.hospitalAcceptance === 'pending';

                      const borderCls =
                        rec.recommendationStatus === 'recommended'
                          ? 'border-emerald-300 ring-1 ring-emerald-200'
                          : rec.recommendationStatus === 'ineligible' ||
                              rec.recommendationStatus === 'declined'
                            ? 'border-red-200 bg-red-50/30'
                            : 'border-slate-200';

                      return (
                        <div
                          key={rec.hospitalId}
                          className={`rounded-2xl border bg-white p-5 shadow-sm ${borderCls}`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-base font-semibold text-navy-950">
                                  {rec.hospitalName}
                                </h3>
                                {rec.recommendationStatus === 'recommended' && (
                                  <StatusBadge label="Recommended" variant="green" dot />
                                )}
                                {rec.recommendationStatus === 'alternative' && (
                                  <StatusBadge label="Alternative Eligible" variant="blue" />
                                )}
                                {rec.recommendationStatus === 'declined' && (
                                  <StatusBadge label="Declined" variant="red" />
                                )}
                                {rec.recommendationStatus === 'ineligible' && (
                                  <StatusBadge label="Ineligible — Excluded" variant="red" />
                                )}
                                <StatusBadge label={freshMeta.label} variant={freshMeta.variant} />
                                <StatusBadge label="SIMULATED DATA" variant="amber" />
                              </div>
                              <p className="mt-1 text-xs text-slate-600">
                                {h.location || rec.area}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-lg font-bold text-navy-950">
                                {rec.etaMinutes != null ? `${rec.etaMinutes} min ETA` : '—'}
                              </p>
                              <p className="text-xs text-slate-500">
                                {rec.distanceKm != null ? `${rec.distanceKm} km` : '—'} •
                                Score:{' '}
                                {rec.totalScore != null ? `${rec.totalScore}/100` : 'Excluded'}
                              </p>
                            </div>
                          </div>

                          <div className="mt-3 text-xs">
                            {rec.eligible ? (
                              <p className="text-emerald-800">
                                <strong>Why recommended/eligible:</strong>{' '}
                                {(rec.reasons || []).join(' ')}
                              </p>
                            ) : (
                              <p className="text-red-700">
                                <strong>Excluded:</strong>{' '}
                                {(rec.exclusionReasons || []).join(' ')}
                              </p>
                            )}
                          </div>

                          {rec.eligible && (
                            <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-3">
                              <button
                                type="button"
                                onClick={() => handleSendPreAlert(rec)}
                                disabled={busy || isPending || isAccepted}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-health-600 bg-white px-3.5 py-2 text-xs font-semibold text-health-600 hover:bg-health-50 disabled:opacity-50"
                              >
                                <Send className="h-3.5 w-3.5" />
                                {isAccepted
                                  ? 'Hospital Accepted'
                                  : isPending
                                    ? 'Pre-Alert Pending'
                                    : 'Send Pre-Alert'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleAssignAmbulance(rec)}
                                disabled={busy || !isAccepted}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-navy-800 disabled:opacity-40"
                              >
                                <Ambulance className="h-3.5 w-3.5" />
                                Assign Ambulance &amp; Confirm
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {activeTab === 'emergencies' && (
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="border-b border-slate-200 px-5 py-4">
                    <h2 className="text-base font-semibold text-navy-950">Active Emergencies</h2>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600 uppercase">
                        <tr>
                          <th className="px-5 py-3">ID</th>
                          <th className="px-5 py-3">Type</th>
                          <th className="px-5 py-3">Location</th>
                          <th className="px-5 py-3">Ambulance</th>
                          <th className="px-5 py-3">Hospital</th>
                          <th className="px-5 py-3">Status</th>
                          <th className="px-5 py-3">ETA</th>
                          <th className="px-5 py-3">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {emergencies.length === 0 ? (
                          <tr>
                            <td colSpan={8} className="px-5 py-8 text-center text-xs text-slate-500">
                              No emergencies registered yet. Use Register Emergency to start.
                            </td>
                          </tr>
                        ) : (
                          emergencies.map((em) => (
                            <tr key={em.emergencyId} className="hover:bg-slate-50">
                              <td className="px-5 py-3 font-mono text-xs font-semibold text-navy-950">
                                {em.emergencyId}
                              </td>
                              <td className="px-5 py-3">
                                <p className="font-medium text-navy-950">{em.emergencyType}</p>
                                <p className="text-xs text-slate-500 capitalize">{em.severity}</p>
                              </td>
                              <td className="px-5 py-3 text-xs text-slate-700">
                                {em.location?.address}
                              </td>
                              <td className="px-5 py-3 text-xs text-slate-700">
                                {em.assignedAmbulanceCode || 'Unassigned'}
                              </td>
                              <td className="px-5 py-3 text-xs text-slate-700">
                                {em.assignedHospitalName || 'Pending'}
                              </td>
                              <td className="px-5 py-3">
                                <StatusBadge
                                  label={(em.status || '').replace(/_/g, ' ')}
                                  variant={
                                    em.status === 'completed'
                                      ? 'green'
                                      : em.status === 'reassignment_required' ||
                                          em.status === 'declined'
                                        ? 'red'
                                        : 'blue'
                                  }
                                />
                              </td>
                              <td className="px-5 py-3 text-xs font-semibold">
                                {em.etaMinutes != null ? `${em.etaMinutes} min` : '—'}
                              </td>
                              <td className="px-5 py-3">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedEmergencyId(em.emergencyId);
                                    setActiveTab('recommendations');
                                  }}
                                  className="text-xs font-semibold text-health-600 hover:underline"
                                >
                                  Monitor
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {activeTab === 'traffic' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-lg font-semibold text-navy-950">
                        Mumbai Traffic &amp; Road Conditions
                      </h2>
                      <p className="text-sm text-slate-600">
                        Simulated demonstration corridors — modifying conditions recalculates
                        active emergency ETAs and routes (not live traffic).
                      </p>
                    </div>
                    <StatusBadge label="SIMULATED TRAFFIC DATA" variant="amber" dot />
                  </div>
                  <div className="grid gap-4 md:grid-cols-2">
                  {traffic.map((corridor) => (
                    <div
                      key={corridor.corridorId}
                      className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <h3 className="text-sm font-semibold text-navy-950">{corridor.name}</h3>
                          <p className="mt-1 text-xs text-slate-600">{corridor.note}</p>
                        </div>
                        <StatusBadge
                          label={
                            corridor.status === 'closed'
                              ? 'Waterlogging / Closed'
                              : corridor.status
                          }
                          variant={
                            corridor.status === 'normal'
                              ? 'green'
                              : corridor.status === 'moderate'
                                ? 'amber'
                                : 'red'
                          }
                        />
                      </div>
                      <div className="mt-4 flex flex-wrap gap-2">
                        {['normal', 'moderate', 'heavy', 'closed'].map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => handleTrafficChange(corridor.corridorId, st)}
                            className={`rounded-lg border px-3 py-1.5 text-xs font-medium capitalize ${
                              corridor.status === st
                                ? 'border-navy-900 bg-navy-900 text-white'
                                : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            {st}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                  </div>
                </div>
              )}

              {activeTab === 'simulation' && (
                <div className="space-y-6">
                  <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="text-lg font-semibold text-navy-950">RUN DEMO SCENARIO</h2>
                        <p className="mt-1 text-sm text-slate-600">
                          Executes the full Andheri East cardiac emergency workflow using
                          actual backend APIs &amp; Socket.IO (step-by-step or auto-play).
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={handleRunScenarioStep}
                          disabled={busy || demoStep >= DEMO_SCENARIO_STEPS.length}
                          className="inline-flex items-center gap-2 rounded-lg bg-health-600 px-4 py-2 text-sm font-semibold text-white hover:bg-health-500 disabled:opacity-50"
                        >
                          <Play className="h-4 w-4" />
                          {demoStep === 0
                            ? 'Start Step-by-Step'
                            : demoStep >= DEMO_SCENARIO_STEPS.length
                              ? 'Complete'
                              : `Next Step (${demoStep + 1}/${DEMO_SCENARIO_STEPS.length})`}
                        </button>
                        <button
                          type="button"
                          onClick={() => setAutoPlay((v) => !v)}
                          disabled={demoStep >= DEMO_SCENARIO_STEPS.length}
                          className={`rounded-lg border px-4 py-2 text-sm font-semibold transition disabled:opacity-50 ${
                            autoPlay
                              ? 'border-amber-400 bg-amber-50 text-amber-800'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {autoPlay ? 'Pause Auto-Play' : 'Auto-Play Demo'}
                        </button>
                      </div>
                    </div>
                    <ol className="mt-5 grid gap-2.5 sm:grid-cols-2">
                      {DEMO_SCENARIO_STEPS.map((step, i) => (
                        <li
                          key={step}
                          className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 text-xs ${
                            i < demoStep
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                              : 'border-slate-200 bg-slate-50 text-slate-600'
                          }`}
                        >
                          <span className="font-bold">{i + 1}.</span> {step}
                        </li>
                      ))}
                    </ol>
                  </div>

                  {/* Manual Hospital Unavailability Simulation */}
                  <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h2 className="text-lg font-semibold text-navy-950">
                          Simulate Hospital Unavailability
                        </h2>
                        <p className="mt-1 text-sm text-slate-600">
                          Forces ICU capacity to 0 on the selected hospital to notify dispatch,
                          recalculate eligibility, and recommend an alternative hospital.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <select
                          value={selectedUnavailableHosp}
                          onChange={(e) => setSelectedUnavailableHosp(e.target.value)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                        >
                          {hospitals.map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.name} ({h.area})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={handleSimulateUnavailable}
                          disabled={busy}
                          className="inline-flex items-center gap-2 rounded-lg border border-amber-400 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 transition hover:bg-amber-100 disabled:opacity-50"
                        >
                          <AlertCircle className="h-4 w-4" />
                          Simulate Unavailable
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
                    <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                      <div className="space-y-3">
                        <div className="flex items-center gap-2">
                          <ShieldAlert className="h-5 w-5 text-red-600" />
                          <h2 className="text-lg font-semibold text-navy-950">
                            Reset Demo Environment
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => setResetOpen(true)}
                          className="inline-flex items-center gap-2 rounded-lg border border-red-300 bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-100"
                        >
                          <RotateCcw className="h-4 w-4" />
                          Reset Demo Environment
                        </button>
                      </div>
                      <div className="max-w-md rounded-xl border border-sky-200 bg-health-50 p-4 text-xs leading-relaxed text-slate-700">
                        <p className="font-semibold text-navy-950">
                          Why is this feature available?
                        </p>
                        <p className="mt-1">
                          This prototype uses simulated hospital and emergency data. During
                          demonstrations, changes made to hospital availability and emergency
                          records are saved. Reset Demo restores the original dataset, allowing
                          judges to test the system repeatedly from a clean starting state.
                        </p>
                      </div>
                    </div>
                  </div>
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
        open={resetOpen}
        title="Reset Demo Environment?"
        description="Restores simulated hospital availability, ambulance statuses, emergencies, and traffic conditions. Demo user accounts are never deleted."
        confirmLabel="Confirm Reset"
        variant="danger"
        onConfirm={handleResetDemo}
        onCancel={() => setResetOpen(false)}
      />
    </div>
  );
}

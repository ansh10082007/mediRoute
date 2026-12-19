/**
 * Readiness & Freshness Confidence Service
 *
 * Freshness thresholds (minutes since last confirmation):
 *   - Green  : <= 15 min (recently confirmed)
 *   - Yellow : 16 - 60 min (aging, verify when possible)
 *   - Red    : > 60 min (stale — NEVER present as confirmed live)
 *   - Unknown: no lastUpdated timestamp
 *
 * Readiness confidence formula (0 - 100):
 *   Freshness (40) + Verification Status (30) + Resource Completeness (30)
 * If readinessStatus === 'unavailable', confidence is 0 for eligibility scoring.
 */

export const FRESHNESS_THRESHOLDS = {
  GREEN_MAX_MINUTES: 15,
  YELLOW_MAX_MINUTES: 60,
};

const FRESHNESS_POINTS = {
  green: 40,
  yellow: 25,
  red: 10,
  unknown: 0,
};

const VERIFICATION_POINTS = {
  confirmed: 30,
  baseline: 15,
  stale: 5,
  unverified: 0,
};

export function getFreshnessInfo(lastUpdated, now = new Date()) {
  if (!lastUpdated) {
    return { freshnessStatus: 'unknown', ageMinutes: null, freshnessLabel: 'Unknown' };
  }

  const ts = new Date(lastUpdated);
  if (Number.isNaN(ts.getTime())) {
    return { freshnessStatus: 'unknown', ageMinutes: null, freshnessLabel: 'Unknown' };
  }

  const ageMinutes = Math.max(0, Math.round((now.getTime() - ts.getTime()) / 60000));

  if (ageMinutes <= FRESHNESS_THRESHOLDS.GREEN_MAX_MINUTES) {
    return {
      freshnessStatus: 'green',
      ageMinutes,
      freshnessLabel: 'Fresh (Confirmed)',
    };
  }
  if (ageMinutes <= FRESHNESS_THRESHOLDS.YELLOW_MAX_MINUTES) {
    return {
      freshnessStatus: 'yellow',
      ageMinutes,
      freshnessLabel: 'Aging — Confirm soon',
    };
  }
  return {
    freshnessStatus: 'red',
    ageMinutes,
    freshnessLabel: 'Stale — Verify before dispatch',
  };
}

export function getCompletenessInfo(hospital) {
  const resources = hospital.resources || {};
  const specialists = hospital.specialists || {};

  const checks = [
    ['totalIcuBeds', resources.totalIcuBeds],
    ['availableIcuBeds', resources.availableIcuBeds],
    ['ventilatorsAvailable', resources.ventilatorsAvailable],
    ['bloodAvailable', resources.bloodAvailable],
    ['cardiologist', specialists.cardiologist],
    ['neurosurgeon', specialists.neurosurgeon],
    ['traumaTeam', specialists.traumaTeam],
    ['pulmonologist', specialists.pulmonologist],
    ['obstetrician', specialists.obstetrician],
  ];

  const unknownFields = checks
    .filter(([, value]) => value === null || value === undefined)
    .map(([key]) => key);

  const knownCount = checks.length - unknownFields.length;
  const completenessPercent = Math.round((knownCount / checks.length) * 100);

  return { knownCount, totalFields: checks.length, completenessPercent, unknownFields };
}

/**
 * Derives hospital readinessStatus from current unknown-safe resource values.
 * Does NOT coerce null to 0 or available.
 */
export function deriveReadinessStatus(hospital) {
  const res = hospital.resources || {};
  const specs = hospital.specialists || {};
  const icu = res.availableIcuBeds;
  const vents = res.ventilatorsAvailable;

  // All key metrics unknown -> unknown
  if (icu === null && vents === null && Object.values(specs).every((v) => v === null)) {
    return 'unknown';
  }

  // Verified zero ICU beds -> unavailable for critical care
  if (icu === 0) {
    return 'unavailable';
  }

  // Unknown ICU or zero ventilators or multiple missing critical fields -> limited/unknown
  if (icu === null || vents === null || res.bloodAvailable === null) {
    return 'limited';
  }

  if (icu >= 2 && vents >= 2) {
    return 'ready';
  }

  return 'limited';
}

export function computeReadinessConfidence(hospital, now = new Date()) {
  const { freshnessStatus, ageMinutes, freshnessLabel } = getFreshnessInfo(
    hospital.lastUpdated,
    now
  );
  const { completenessPercent, unknownFields } = getCompletenessInfo(hospital);

  // Stale records must never receive full confirmed verification points
  const effectiveVerification =
    freshnessStatus === 'red' && hospital.verificationStatus === 'confirmed'
      ? 'stale'
      : hospital.verificationStatus || 'unverified';

  const freshnessScore = FRESHNESS_POINTS[freshnessStatus] ?? 0;
  const verificationScore = VERIFICATION_POINTS[effectiveVerification] ?? 0;
  const completenessScore = Math.round((completenessPercent / 100) * 30);

  const rawConfidence = Math.min(100, freshnessScore + verificationScore + completenessScore);
  const readinessConfidence =
    hospital.readinessStatus === 'unavailable' ? 0 : rawConfidence;

  return {
    readinessConfidence,
    rawConfidence,
    freshnessStatus,
    freshnessLabel,
    ageMinutes,
    completenessPercent,
    unknownFields,
    effectiveVerification,
    isStale: freshnessStatus === 'red' || freshnessStatus === 'unknown',
  };
}

export function enrichHospitalReadiness(hospitalDoc, now = new Date()) {
  const obj = typeof hospitalDoc.toJSON === 'function' ? hospitalDoc.toJSON() : { ...hospitalDoc };
  return {
    ...obj,
    readiness: computeReadinessConfidence(obj, now),
  };
}

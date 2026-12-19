import { computeReadinessConfidence } from './readinessService.js';
import { calculateRoute } from './routingService.js';

export const SPECIALIST_BY_EMERGENCY_TYPE = {
  'Cardiac emergency': 'cardiologist',
  Stroke: 'neurosurgeon',
  'Major trauma': 'traumaTeam',
  'Respiratory emergency': 'pulmonologist',
  'Obstetric emergency': 'obstetrician',
};

const SPECIALIST_DISPLAY = {
  cardiologist: 'cardiologist',
  neurosurgeon: 'neurosurgeon',
  traumaTeam: 'trauma team',
  pulmonologist: 'pulmonologist',
  obstetrician: 'obstetrician',
};

function clamp(min, max, value) {
  return Math.max(min, Math.min(max, value));
}

/**
 * Checks whether a single hospital meets essential clinical requirements.
 * NEVER treats null / undefined (unknown) as available.
 */
export function evaluateClinicalEligibility(hospital, requirements = {}, declinedSet = new Set()) {
  const id = (hospital._id || hospital.id || hospital.code)?.toString();
  const res = hospital.resources || {};
  const specs = hospital.specialists || {};

  const exclusionReasons = [];
  const unknownFields = [];
  const matchedReasons = [];

  const isDeclined = declinedSet.has(id);
  if (isDeclined) {
    exclusionReasons.push('Hospital declined capacity for this emergency.');
  }

  if (hospital.readinessStatus === 'unavailable') {
    exclusionReasons.push('Hospital currently marked unavailable.');
  }

  if (requirements.icuRequired) {
    if (res.availableIcuBeds === null || res.availableIcuBeds === undefined) {
      unknownFields.push('availableIcuBeds');
      exclusionReasons.push('ICU bed availability is unknown (not treated as available).');
    } else if (res.availableIcuBeds < 1) {
      exclusionReasons.push('0 ICU beds available.');
    } else {
      matchedReasons.push(`${res.availableIcuBeds} ICU bed(s) available.`);
    }
  }

  if (requirements.ventilatorRequired) {
    if (res.ventilatorsAvailable === null || res.ventilatorsAvailable === undefined) {
      unknownFields.push('ventilatorsAvailable');
      exclusionReasons.push('Ventilator availability is unknown (not treated as available).');
    } else if (res.ventilatorsAvailable < 1) {
      exclusionReasons.push('0 ventilators available.');
    } else {
      matchedReasons.push(`${res.ventilatorsAvailable} ventilator(s) available.`);
    }
  }

  if (requirements.bloodRequired) {
    if (res.bloodAvailable === null || res.bloodAvailable === undefined) {
      unknownFields.push('bloodAvailable');
      exclusionReasons.push('Blood bank availability is unknown (not treated as available).');
    } else if (res.bloodAvailable === false) {
      exclusionReasons.push('Blood bank currently unavailable.');
    } else if (requirements.bloodGroup) {
      const units = res.bloodUnits?.[requirements.bloodGroup];
      if (units === null || units === undefined) {
        unknownFields.push(`bloodUnits.${requirements.bloodGroup}`);
        exclusionReasons.push(
          `Blood group ${requirements.bloodGroup.replace('_', '')} stock is unknown.`
        );
      } else if (units < 1) {
        exclusionReasons.push(
          `0 units of ${requirements.bloodGroup.replace('_', '')} blood available.`
        );
      } else {
        matchedReasons.push(
          `${units} unit(s) of ${requirements.bloodGroup.replace('_', '')} blood available.`
        );
      }
    } else {
      matchedReasons.push('Blood bank available.');
    }
  }

  const reqSpec = requirements.specialist;
  let specialistCount = 0;
  if (reqSpec && reqSpec !== 'none') {
    const count = specs[reqSpec];
    const specLabel = SPECIALIST_DISPLAY[reqSpec] || reqSpec;
    if (count === null || count === undefined) {
      unknownFields.push(`specialists.${reqSpec}`);
      exclusionReasons.push(`${specLabel} duty availability is unknown (not treated as available).`);
    } else if (count < 1) {
      exclusionReasons.push(`No ${specLabel} on duty.`);
    } else {
      specialistCount = count;
      matchedReasons.push(`${count} ${specLabel} on duty.`);
    }
  }

  return {
    eligible: exclusionReasons.length === 0,
    isDeclined,
    exclusionReasons,
    unknownFields,
    matchedReasons,
    specialistCount,
  };
}

/**
 * Full 4-step matching engine:
 *   1. Clinical capability filtering (excludes missing/zero/unknown essentials)
 *   2. Readiness confidence scoring (freshness + verification + completeness)
 *   3. Route & simulated Mumbai traffic/flooding ETA calculation
 *   4. Transparent weighted ranking:
 *        totalScore = 0.40 * readinessConfidence + 0.40 * etaScore + 0.20 * resourceBufferScore
 */
export async function matchHospitals({
  origin,
  emergencyType,
  requirements = {},
  hospitals = [],
  trafficConditions = [],
  declinedHospitalIds = [],
  useExternalOsrm = true,
  now = new Date(),
}) {
  const effectiveRequirements = {
    ...requirements,
    specialist:
      requirements.specialist ||
      SPECIALIST_BY_EMERGENCY_TYPE[emergencyType] ||
      'none',
  };

  const declinedSet = new Set(declinedHospitalIds.map((id) => id.toString()));

  const evaluations = await Promise.all(
    hospitals.map(async (hDoc) => {
      const h = typeof hDoc.toJSON === 'function' ? hDoc.toJSON() : hDoc;
      const hospitalId = h._id || h.id;

      const readiness = computeReadinessConfidence(h, now);
      const clinical = evaluateClinicalEligibility(h, effectiveRequirements, declinedSet);
      const route = await calculateRoute(origin, h.coordinates, trafficConditions, {
        useExternalOsrm,
      });

      const reasons = [...clinical.matchedReasons];
      let totalScore = null;

      if (clinical.eligible) {
        const etaScore = clamp(0, 100, 100 - route.etaMinutes * 1.8);
        const icuCount = h.resources?.availableIcuBeds || 0;
        const ventCount = h.resources?.ventilatorsAvailable || 0;
        const bufferScore = clamp(
          0,
          100,
          icuCount * 8 + ventCount * 5 + clinical.specialistCount * 10
        );

        totalScore = Math.round(
          readiness.readinessConfidence * 0.4 + etaScore * 0.4 + bufferScore * 0.2
        );

        if (readiness.freshnessStatus === 'green') {
          reasons.push(`Recently confirmed (${readiness.ageMinutes} min ago).`);
        } else if (readiness.freshnessStatus === 'yellow') {
          reasons.push(
            `Aging data (${readiness.ageMinutes} min ago) — confirm before dispatch.`
          );
        } else if (readiness.freshnessStatus === 'red') {
          reasons.push(
            `Warning: stale data (${readiness.ageMinutes} min ago) — MUST verify before departure.`
          );
        }

        reasons.push(
          `Est. ${route.etaMinutes} min (${route.distanceKm} km). ${route.trafficNote}`
        );
      }

      return {
        hospitalId,
        hospitalCode: h.code,
        hospitalName: h.name,
        area: h.area,
        location: h.location,
        coordinates: h.coordinates,
        eligible: clinical.eligible,
        isDeclined: clinical.isDeclined,
        totalScore,
        readinessConfidence: readiness.readinessConfidence,
        freshnessStatus: readiness.freshnessStatus,
        freshnessLabel: readiness.freshnessLabel,
        ageMinutes: readiness.ageMinutes,
        isStale: readiness.isStale,
        distanceKm: route.distanceKm,
        etaMinutes: route.etaMinutes,
        trafficNote: route.trafficNote,
        isRouteFallback: route.isFallback,
        hasClosedCorridor: route.hasClosedCorridor,
        reasons,
        exclusionReasons: clinical.exclusionReasons,
        unknownFields: Array.from(
          new Set([...clinical.unknownFields, ...readiness.unknownFields])
        ),
        routeGeometry: route.geometry,
        altRouteGeometry: route.altGeometry,
        resources: h.resources,
        specialists: h.specialists,
      };
    })
  );

  // Rank eligible hospitals strictly by totalScore descending, then ETA ascending
  const eligibleSorted = evaluations
    .filter((e) => e.eligible)
    .sort((a, b) => {
      if ((b.totalScore ?? 0) !== (a.totalScore ?? 0)) {
        return (b.totalScore ?? 0) - (a.totalScore ?? 0);
      }
      return (a.etaMinutes ?? 999) - (b.etaMinutes ?? 999);
    });

  const recommendedId = eligibleSorted[0]?.hospitalId?.toString() || null;

  const ranked = evaluations
    .map((e) => {
      let recommendationStatus = 'ineligible';
      if (e.isDeclined) recommendationStatus = 'declined';
      else if (e.eligible && e.hospitalId?.toString() === recommendedId) {
        recommendationStatus = 'recommended';
      } else if (e.eligible) {
        recommendationStatus = 'alternative';
      }
      return { ...e, recommendationStatus };
    })
    .sort((a, b) => {
      const order = { recommended: 0, alternative: 1, declined: 2, ineligible: 3 };
      if (order[a.recommendationStatus] !== order[b.recommendationStatus]) {
        return order[a.recommendationStatus] - order[b.recommendationStatus];
      }
      if (a.eligible && b.eligible) {
        return (b.totalScore ?? 0) - (a.totalScore ?? 0);
      }
      return (a.etaMinutes ?? 999) - (b.etaMinutes ?? 999);
    });

  return {
    recommended: ranked.find((r) => r.recommendationStatus === 'recommended') || null,
    alternatives: ranked.filter((r) => r.recommendationStatus === 'alternative'),
    declined: ranked.filter((r) => r.recommendationStatus === 'declined'),
    ineligible: ranked.filter((r) => r.recommendationStatus === 'ineligible'),
    all: ranked,
  };
}

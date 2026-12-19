import Emergency from '../models/Emergency.js';
import Hospital from '../models/Hospital.js';
import TrafficCondition from '../models/TrafficCondition.js';
import { evaluateClinicalEligibility, matchHospitals } from './hospitalMatchingService.js';

/**
 * Generates compact recommendation snapshots suitable for storing on Emergency.
 */
export function toRecommendationSnapshots(matchAll = []) {
  return matchAll.map((r) => ({
    hospitalId: r.hospitalId,
    hospitalName: r.hospitalName,
    area: r.area,
    eligible: r.eligible,
    recommendationStatus: r.recommendationStatus,
    totalScore: r.totalScore,
    readinessConfidence: r.readinessConfidence,
    freshnessStatus: r.freshnessStatus,
    distanceKm: r.distanceKm,
    etaMinutes: r.etaMinutes,
    trafficNote: r.trafficNote,
    isRouteFallback: r.isRouteFallback,
    reasons: r.reasons,
    exclusionReasons: r.exclusionReasons,
    unknownFields: r.unknownFields,
    routeGeometry: r.routeGeometry,
    altRouteGeometry: r.altRouteGeometry,
  }));
}

/**
 * When a hospital loses critical capacity or is marked unavailable,
 * finds active emergencies targeting it and flags them for reassignment
 * with freshly computed alternative recommendations.
 */
export async function handleHospitalCapacityDrop(hospital) {
  const activeStatuses = [
    'pre_alert_sent',
    'accepted',
    'ambulance_assigned',
    'en_route_to_patient',
    'patient_onboard',
    'en_route_to_hospital',
  ];

  const affected = await Emergency.find({
    status: { $in: activeStatuses },
    $or: [
      { assignedHospital: hospital._id },
      { 'preAlert.hospitalId': hospital._id },
    ],
  });

  if (affected.length === 0) return [];

  const [allHospitals, traffic] = await Promise.all([
    Hospital.find(),
    TrafficCondition.find(),
  ]);

  const flaggedIds = [];

  for (const emergency of affected) {
    const check = evaluateClinicalEligibility(hospital, emergency.requirements);
    if (check.eligible) continue;

    // Exclude the now-ineligible hospital from the re-recommendation
    const declinedList = Array.from(
      new Set([
        ...(emergency.declinedHospitalIds || []).map((id) => id.toString()),
        hospital._id.toString(),
      ])
    );

    const matching = await matchHospitals({
      origin: emergency.location,
      emergencyType: emergency.emergencyType,
      requirements: emergency.requirements,
      hospitals: allHospitals,
      trafficConditions: traffic,
      declinedHospitalIds: declinedList,
    });

    emergency.status = 'reassignment_required';
    emergency.recommendedHospitals = toRecommendationSnapshots(matching.all);
    emergency.timeline.push({
      event: 'reassignment_required',
      actorRole: 'system',
      note: `${hospital.name} can no longer meet clinical requirements (${check.exclusionReasons.join(' ')}). Alternative recommended: ${matching.recommended?.hospitalName || 'None currently eligible'}.`,
    });

    await emergency.save();
    flaggedIds.push({
      emergencyId: emergency._id,
      emergencyCode: emergency.emergencyId,
      recommendedHospital: matching.recommended?.hospitalName || null,
      reasons: check.exclusionReasons,
    });
  }

  return flaggedIds;
}

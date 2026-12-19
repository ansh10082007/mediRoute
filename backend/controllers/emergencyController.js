import Emergency from '../models/Emergency.js';
import Hospital from '../models/Hospital.js';
import Ambulance from '../models/Ambulance.js';
import TrafficCondition from '../models/TrafficCondition.js';
import {
  matchHospitals,
  SPECIALIST_BY_EMERGENCY_TYPE,
} from '../services/hospitalMatchingService.js';
import { calculateRoute } from '../services/routingService.js';
import { toRecommendationSnapshots } from '../services/preAlertService.js';
import {
  emitAmbulanceAssigned,
  emitDestinationChanged,
  emitEmergencyCreated,
  emitHospitalAccepted,
  emitHospitalDeclined,
  emitHospitalPreAlert,
} from '../socket/socketHandler.js';

const VALID_TYPES = Object.keys(SPECIALIST_BY_EMERGENCY_TYPE);
const VALID_SEVERITIES = ['critical', 'high', 'moderate'];

async function generateEmergencyCode() {
  const count = await Emergency.countDocuments();
  return `EMR-${1001 + count}`;
}

/**
 * GET /api/emergencies
 * Role-scoped emergency list.
 */
export async function getEmergencies(req, res, next) {
  try {
    const query = {};
    if (req.user.role === 'hospital') {
      const hospitalId = req.user.hospitalId?._id || req.user.hospitalId;
      if (!hospitalId) {
        return res.status(200).json({ success: true, count: 0, emergencies: [] });
      }
      query.$or = [
        { assignedHospital: hospitalId },
        { 'preAlert.hospitalId': hospitalId },
      ];
    } else if (req.user.role === 'ambulance') {
      const ambulanceId = req.user.ambulanceId?._id || req.user.ambulanceId;
      if (!ambulanceId) {
        return res.status(200).json({ success: true, count: 0, emergencies: [] });
      }
      query.assignedAmbulance = ambulanceId;
    }

    const emergencies = await Emergency.find(query)
      .populate('assignedHospital', 'code name area location coordinates readinessStatus lastUpdated')
      .populate('assignedAmbulance', 'ambulanceId vehicleNumber crewName status location')
      .populate('preAlert.hospitalId', 'code name area location')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      dataSource: 'SIMULATED DATA',
      count: emergencies.length,
      emergencies,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/emergencies/:id
 */
export async function getEmergencyById(req, res, next) {
  try {
    const emergency = await Emergency.findById(req.params.id)
      .populate('assignedHospital', 'code name area location coordinates readinessStatus lastUpdated')
      .populate('assignedAmbulance', 'ambulanceId vehicleNumber crewName status location')
      .populate('preAlert.hospitalId', 'code name area location');

    if (!emergency) {
      return res.status(404).json({ success: false, error: 'Emergency not found.' });
    }

    if (req.user.role === 'hospital') {
      const hospitalId = (req.user.hospitalId?._id || req.user.hospitalId)?.toString();
      const assignedMatch = emergency.assignedHospital?._id?.toString() === hospitalId;
      const preAlertMatch =
        (emergency.preAlert?.hospitalId?._id || emergency.preAlert?.hospitalId)?.toString() ===
        hospitalId;
      if (!assignedMatch && !preAlertMatch) {
        return res.status(403).json({
          success: false,
          error: 'Forbidden: emergency is not associated with your hospital.',
        });
      }
    } else if (req.user.role === 'ambulance') {
      const ambulanceId = (req.user.ambulanceId?._id || req.user.ambulanceId)?.toString();
      if (emergency.assignedAmbulance?._id?.toString() !== ambulanceId) {
        return res.status(403).json({
          success: false,
          error: 'Forbidden: emergency is not assigned to your ambulance.',
        });
      }
    }

    return res.status(200).json({ success: true, emergency });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/emergencies
 * Registers a new emergency and immediately runs the hospital matching engine.
 */
export async function createEmergency(req, res, next) {
  try {
    const { location, emergencyType, severity, requirements = {} } = req.body || {};

    if (
      !location ||
      !location.address ||
      typeof location.lat !== 'number' ||
      typeof location.lng !== 'number'
    ) {
      return res.status(400).json({
        success: false,
        error: 'Valid patient location (address, lat, lng) is required.',
      });
    }

    if (!VALID_TYPES.includes(emergencyType)) {
      return res.status(400).json({
        success: false,
        error: `Invalid emergencyType. Allowed: ${VALID_TYPES.join(', ')}`,
      });
    }

    if (!VALID_SEVERITIES.includes(severity)) {
      return res.status(400).json({
        success: false,
        error: `Invalid severity. Allowed: ${VALID_SEVERITIES.join(', ')}`,
      });
    }

    const effectiveRequirements = {
      specialist:
        requirements.specialist || SPECIALIST_BY_EMERGENCY_TYPE[emergencyType] || 'none',
      icuRequired: Boolean(requirements.icuRequired),
      ventilatorRequired: Boolean(requirements.ventilatorRequired),
      bloodRequired: Boolean(requirements.bloodRequired),
      bloodGroup: requirements.bloodRequired ? requirements.bloodGroup || null : null,
    };

    const [hospitals, traffic] = await Promise.all([
      Hospital.find(),
      TrafficCondition.find(),
    ]);

    const matching = await matchHospitals({
      origin: { lat: location.lat, lng: location.lng },
      emergencyType,
      requirements: effectiveRequirements,
      hospitals,
      trafficConditions: traffic,
    });

    const emergencyId = await generateEmergencyCode();
    const emergency = await Emergency.create({
      emergencyId,
      location: {
        address: location.address.trim(),
        area: location.area || 'Mumbai',
        lat: location.lat,
        lng: location.lng,
      },
      emergencyType,
      severity,
      requirements: effectiveRequirements,
      status: 'pending_matching',
      recommendedHospitals: toRecommendationSnapshots(matching.all),
      timeline: [
        {
          event: 'emergency_created',
          actorRole: req.user.role,
          note: `${emergencyType} (${severity}) registered at ${location.address}. Recommended: ${matching.recommended?.hospitalName || 'None eligible'}.`,
        },
      ],
      dataSource: 'SIMULATED DATA',
      isDemo: true,
    });

    emitEmergencyCreated({ emergency, matching });

    return res.status(201).json({
      success: true,
      emergency,
      matching,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/emergencies/:id/recommend
 * Re-runs matching engine using current MongoDB hospital availability & traffic conditions.
 */
export async function recommendHospitals(req, res, next) {
  try {
    const emergency = await Emergency.findById(req.params.id);
    if (!emergency) {
      return res.status(404).json({ success: false, error: 'Emergency not found.' });
    }

    const [hospitals, traffic] = await Promise.all([
      Hospital.find(),
      TrafficCondition.find(),
    ]);

    const matching = await matchHospitals({
      origin: emergency.location,
      emergencyType: emergency.emergencyType,
      requirements: emergency.requirements,
      hospitals,
      trafficConditions: traffic,
      declinedHospitalIds: emergency.declinedHospitalIds || [],
    });

    emergency.recommendedHospitals = toRecommendationSnapshots(matching.all);
    emergency.timeline.push({
      event: 'matching_recomputed',
      actorRole: req.user.role,
      note: `Matching refreshed. Top recommendation: ${matching.recommended?.hospitalName || 'None eligible'}.`,
    });
    await emergency.save();

    return res.status(200).json({
      success: true,
      emergency,
      matching,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/emergencies/:id/pre-alert
 * Sends an advance emergency notification to an eligible hospital.
 */
export async function sendPreAlert(req, res, next) {
  try {
    const { hospitalId } = req.body || {};
    if (!hospitalId) {
      return res.status(400).json({
        success: false,
        error: 'hospitalId is required to send a pre-alert.',
      });
    }

    const [emergency, hospital, allHospitals, traffic] = await Promise.all([
      Emergency.findById(req.params.id),
      Hospital.findById(hospitalId),
      Hospital.find(),
      TrafficCondition.find(),
    ]);

    if (!emergency) {
      return res.status(404).json({ success: false, error: 'Emergency not found.' });
    }
    if (!hospital) {
      return res.status(404).json({ success: false, error: 'Hospital not found.' });
    }

    // Re-verify clinical eligibility before pre-alerting
    const matching = await matchHospitals({
      origin: emergency.location,
      emergencyType: emergency.emergencyType,
      requirements: emergency.requirements,
      hospitals: allHospitals,
      trafficConditions: traffic,
      declinedHospitalIds: emergency.declinedHospitalIds || [],
    });

    const candidate = matching.all.find(
      (r) => r.hospitalId.toString() === hospital._id.toString()
    );
    if (!candidate || !candidate.eligible) {
      return res.status(400).json({
        success: false,
        error: `${hospital.name} is not eligible for this emergency: ${(candidate?.exclusionReasons || ['Requirements not met']).join(' ')}`,
      });
    }

    emergency.recommendedHospitals = toRecommendationSnapshots(matching.all);
    emergency.preAlert = {
      hospitalId: hospital._id,
      status: 'pending',
      sentAt: new Date(),
      respondedAt: null,
      declineReason: null,
    };
    emergency.status = 'pre_alert_sent';
    emergency.routeInfo = {
      distanceKm: candidate.distanceKm,
      etaMinutes: candidate.etaMinutes,
      trafficNote: candidate.trafficNote,
      isFallback: candidate.isRouteFallback,
      geometry: candidate.routeGeometry,
      altGeometry: candidate.altRouteGeometry,
    };
    emergency.timeline.push({
      event: 'pre_alert_sent',
      actorRole: req.user.role,
      note: `Pre-alert sent to ${hospital.name} (ETA ${candidate.etaMinutes} min).`,
    });

    await emergency.save();

    emitHospitalPreAlert({
      emergency,
      hospitalId: hospital._id,
      hospitalName: hospital.name,
    });

    return res.status(200).json({
      success: true,
      emergency,
      preAlertHospital: hospital.name,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/emergencies/:id/respond
 * Hospital staff accepts or declines a pre-alert.
 * On decline, automatically computes the next eligible alternative hospital.
 */
export async function respondToPreAlert(req, res, next) {
  try {
    const { decision, reason = '' } = req.body || {};
    if (!['accept', 'decline'].includes(decision)) {
      return res.status(400).json({
        success: false,
        error: "decision must be 'accept' or 'decline'.",
      });
    }

    const emergency = await Emergency.findById(req.params.id);
    if (!emergency) {
      return res.status(404).json({ success: false, error: 'Emergency not found.' });
    }

    const userHospitalId = (req.user.hospitalId?._id || req.user.hospitalId)?.toString();
    const targetHospitalId = emergency.preAlert?.hospitalId?.toString();

    if (req.user.role === 'hospital' && userHospitalId !== targetHospitalId) {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: you can only respond to pre-alerts sent to your hospital.',
      });
    }

    if (!targetHospitalId || emergency.preAlert.status !== 'pending') {
      return res.status(400).json({
        success: false,
        error: 'No pending pre-alert awaiting response for this emergency.',
      });
    }

    const hospital = await Hospital.findById(targetHospitalId);
    const hospName = hospital?.name || 'Hospital';

    if (decision === 'accept') {
      emergency.preAlert.status = 'accepted';
      emergency.preAlert.respondedAt = new Date();
      emergency.assignedHospital = targetHospitalId;
      emergency.status = 'accepted';
      emergency.timeline.push({
        event: 'hospital_accepted',
        actorRole: req.user.role,
        note: `${hospName} confirmed acceptance for ${emergency.emergencyId}.`,
      });
      await emergency.save();

      emitHospitalAccepted({
        emergency,
        hospitalId: targetHospitalId,
        hospitalName: hospName,
      });

      return res.status(200).json({
        success: true,
        decision: 'accept',
        emergency,
      });
    }

    // Decline path -> exclude hospital & recommend next eligible alternative
    const declinedSet = new Set(
      (emergency.declinedHospitalIds || []).map((id) => id.toString())
    );
    declinedSet.add(targetHospitalId);
    emergency.declinedHospitalIds = Array.from(declinedSet);

    emergency.preAlert.status = 'declined';
    emergency.preAlert.respondedAt = new Date();
    emergency.preAlert.declineReason = reason || 'Capacity unavailable';
    emergency.status = 'declined';

    const [hospitals, traffic] = await Promise.all([
      Hospital.find(),
      TrafficCondition.find(),
    ]);

    const alternativeMatching = await matchHospitals({
      origin: emergency.location,
      emergencyType: emergency.emergencyType,
      requirements: emergency.requirements,
      hospitals,
      trafficConditions: traffic,
      declinedHospitalIds: emergency.declinedHospitalIds,
    });

    emergency.recommendedHospitals = toRecommendationSnapshots(alternativeMatching.all);
    emergency.timeline.push({
      event: 'hospital_declined',
      actorRole: req.user.role,
      note: `${hospName} declined (${emergency.preAlert.declineReason}). Next eligible alternative: ${alternativeMatching.recommended?.hospitalName || 'None currently eligible'}.`,
    });

    await emergency.save();

    emitHospitalDeclined({
      emergency,
      hospitalId: targetHospitalId,
      hospitalName: hospName,
      reason: emergency.preAlert.declineReason,
      alternativeMatching,
    });

    return res.status(200).json({
      success: true,
      decision: 'decline',
      emergency,
      alternativeMatching,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/emergencies/:id/assign
 * Dispatcher confirms ambulance + accepted destination hospital.
 */
export async function assignEmergency(req, res, next) {
  try {
    const { ambulanceId, hospitalId } = req.body || {};
    if (!ambulanceId || !hospitalId) {
      return res.status(400).json({
        success: false,
        error: 'Both ambulanceId and hospitalId are required.',
      });
    }

    const [emergency, ambulance, hospital, traffic] = await Promise.all([
      Emergency.findById(req.params.id),
      Ambulance.findById(ambulanceId),
      Hospital.findById(hospitalId),
      TrafficCondition.find(),
    ]);

    if (!emergency) {
      return res.status(404).json({ success: false, error: 'Emergency not found.' });
    }
    if (!ambulance) {
      return res.status(404).json({ success: false, error: 'Ambulance not found.' });
    }
    if (!hospital) {
      return res.status(404).json({ success: false, error: 'Hospital not found.' });
    }

    // Require hospital acceptance before confirming destination assignment
    const acceptedSameHospital =
      emergency.preAlert?.status === 'accepted' &&
      emergency.preAlert?.hospitalId?.toString() === hospital._id.toString();

    if (!acceptedSameHospital) {
      return res.status(400).json({
        success: false,
        error:
          'Destination cannot be confirmed until the selected hospital accepts the pre-alert.',
      });
    }

    const previousHospitalId = emergency.assignedHospital?.toString();
    const isReassignment =
      previousHospitalId && previousHospitalId !== hospital._id.toString();

    const route = await calculateRoute(emergency.location, hospital.coordinates, traffic);

    emergency.assignedAmbulance = ambulance._id;
    emergency.assignedHospital = hospital._id;
    emergency.status = 'ambulance_assigned';
    emergency.routeInfo = {
      distanceKm: route.distanceKm,
      etaMinutes: route.etaMinutes,
      trafficNote: route.trafficNote,
      isFallback: route.isFallback,
      geometry: route.geometry,
      altGeometry: route.altGeometry,
    };
    emergency.timeline.push({
      event: isReassignment ? 'destination_changed' : 'ambulance_assigned',
      actorRole: req.user.role,
      note: `${ambulance.ambulanceId} ${isReassignment ? 'reassigned' : 'assigned'} → ${hospital.name} (ETA ${route.etaMinutes} min).`,
    });

    ambulance.assignedEmergency = emergency._id;
    ambulance.destinationHospital = hospital._id;
    ambulance.status = 'dispatched';

    await Promise.all([emergency.save(), ambulance.save()]);

    if (isReassignment) {
      emitDestinationChanged({
        emergency,
        ambulance,
        previousHospitalId,
        newHospital: hospital,
      });
    } else {
      emitAmbulanceAssigned({ emergency, ambulance, hospital });
    }

    return res.status(200).json({
      success: true,
      reassigned: Boolean(isReassignment),
      emergency,
      ambulance,
    });
  } catch (err) {
    return next(err);
  }
}

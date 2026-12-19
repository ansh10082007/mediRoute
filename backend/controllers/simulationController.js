import Hospital from '../models/Hospital.js';
import Ambulance from '../models/Ambulance.js';
import Emergency from '../models/Emergency.js';
import TrafficCondition from '../models/TrafficCondition.js';
import {
  AMBULANCES_SEED,
  TRAFFIC_CONDITIONS_SEED,
  buildHospitalsSeed,
} from '../data/seedData.js';
import { TRAFFIC_MODEL, calculateRoute } from '../services/routingService.js';
import { matchHospitals } from '../services/hospitalMatchingService.js';
import {
  handleHospitalCapacityDrop,
  toRecommendationSnapshots,
} from '../services/preAlertService.js';
import { enrichHospitalReadiness } from '../services/readinessService.js';
import {
  emitAmbulanceAssigned,
  emitDemoReset,
  emitDestinationChanged,
  emitEmergencyCreated,
  emitHospitalAccepted,
  emitHospitalAvailabilityUpdated,
  emitHospitalPreAlert,
  emitTrafficUpdated,
} from '../socket/socketHandler.js';

const ACTIVE_STATUSES = [
  'pending_matching',
  'pre_alert_sent',
  'accepted',
  'declined',
  'ambulance_assigned',
  'en_route_to_patient',
  'patient_onboard',
  'en_route_to_hospital',
  'reassignment_required',
];

/**
 * GET /api/simulation/traffic
 */
export async function getTrafficConditions(_req, res, next) {
  try {
    const conditions = await TrafficCondition.find().sort({ name: 1 });
    return res.status(200).json({
      success: true,
      dataSource: 'SIMULATED DATA',
      model: TRAFFIC_MODEL,
      conditions,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/simulation/traffic
 * Updates simulated Mumbai traffic/waterlogging corridor status,
 * recalculates routes & ETAs for all active emergencies, and broadcasts via Socket.IO.
 */
export async function updateTrafficCondition(req, res, next) {
  try {
    const { corridorId, status, note } = req.body || {};
    if (!corridorId || !['normal', 'moderate', 'heavy', 'closed'].includes(status)) {
      return res.status(400).json({
        success: false,
        error: "Valid corridorId and status ('normal' | 'moderate' | 'heavy' | 'closed') are required.",
      });
    }

    const model = TRAFFIC_MODEL[status];
    const corridor = await TrafficCondition.findOneAndUpdate(
      { corridorId: corridorId.toUpperCase() },
      {
        $set: {
          status,
          multiplier: model.multiplier,
          penaltyMinutes: model.penaltyMinutes,
          note:
            note ||
            (status === 'closed'
              ? 'Simulated waterlogging / road closure. Detour penalty applied.'
              : `Simulated ${status} traffic condition.`),
        },
      },
      { new: true }
    );

    if (!corridor) {
      return res.status(404).json({
        success: false,
        error: `Traffic corridor '${corridorId}' not found.`,
      });
    }

    // Recalculate active emergencies' routes and recommendation snapshots
    const [allConditions, hospitals, activeEmergencies] = await Promise.all([
      TrafficCondition.find().sort({ name: 1 }),
      Hospital.find(),
      Emergency.find({ status: { $in: ACTIVE_STATUSES } }),
    ]);

    const hospById = new Map(hospitals.map((h) => [h._id.toString(), h]));
    const updatedSummaries = [];
    const affectedAmbulanceIds = [];

    for (const em of activeEmergencies) {
      const matching = await matchHospitals({
        origin: em.location,
        emergencyType: em.emergencyType,
        requirements: em.requirements,
        hospitals,
        trafficConditions: allConditions,
        declinedHospitalIds: em.declinedHospitalIds || [],
      });
      em.recommendedHospitals = toRecommendationSnapshots(matching.all);

      const destId = (em.assignedHospital || em.preAlert?.hospitalId)?.toString();
      if (destId && hospById.has(destId)) {
        const destHosp = hospById.get(destId);
        const route = await calculateRoute(em.location, destHosp.coordinates, allConditions);
        em.routeInfo = {
          distanceKm: route.distanceKm,
          etaMinutes: route.etaMinutes,
          trafficNote: route.trafficNote,
          isFallback: route.isFallback,
          geometry: route.geometry,
          altGeometry: route.altGeometry,
        };
      }

      em.timeline.push({
        event: 'traffic_recalculated',
        actorRole: req.user.role,
        note: `Routes recalculated after ${corridor.name} changed to ${status}.`,
      });
      await em.save();

      if (em.assignedAmbulance) {
        affectedAmbulanceIds.push(em.assignedAmbulance.toString());
      }

      updatedSummaries.push({
        emergencyId: em.emergencyId,
        etaMinutes: em.routeInfo?.etaMinutes ?? null,
        trafficNote: em.routeInfo?.trafficNote ?? null,
      });
    }

    emitTrafficUpdated({
      conditions: allConditions,
      updatedEmergencies: updatedSummaries,
      affectedAmbulanceIds: Array.from(new Set(affectedAmbulanceIds)),
    });

    return res.status(200).json({
      success: true,
      dataSource: 'SIMULATED DATA',
      corridor,
      conditions: allConditions,
      updatedEmergencies: updatedSummaries,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/simulation/unavailable
 * Simulates a hospital suddenly losing ICU capacity to verify live reassignment flow.
 */
export async function simulateHospitalUnavailable(req, res, next) {
  try {
    const { hospitalId, hospitalCode = 'HOSP-CITYCARE' } = req.body || {};
    const hospital = hospitalId
      ? await Hospital.findById(hospitalId)
      : await Hospital.findOne({ code: hospitalCode.toUpperCase() });

    if (!hospital) {
      return res.status(404).json({ success: false, error: 'Hospital not found.' });
    }

    hospital.resources.availableIcuBeds = 0;
    hospital.readinessStatus = 'unavailable';
    hospital.verificationStatus = 'confirmed';
    hospital.lastUpdated = new Date();
    await hospital.save();

    const affectedEmergencies = await handleHospitalCapacityDrop(hospital);
    const enriched = enrichHospitalReadiness(hospital);

    emitHospitalAvailabilityUpdated({ hospital: enriched, affectedEmergencies });

    return res.status(200).json({
      success: true,
      hospital: enriched,
      affectedEmergencies,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/simulation/run
 * Executes real backend steps for the Andheri East cardiac emergency demo scenario.
 * Accepts { step: 1..8, emergencyId? } for step-by-step interactive control.
 */
export async function runSimulation(req, res, next) {
  try {
    const step = Number(req.body?.step || 1);
    const [hospitals, traffic] = await Promise.all([
      Hospital.find(),
      TrafficCondition.find(),
    ]);

    const cityCare = hospitals.find((h) => h.code === 'HOSP-CITYCARE');
    const amb101 = await Ambulance.findOne({ ambulanceId: 'AMB-101' });

    if (!cityCare || !amb101) {
      return res.status(400).json({
        success: false,
        error: 'Seed data missing (CityCare Hospital or AMB-101). Run npm run seed first.',
      });
    }

    // Step 1: Register cardiac emergency in Andheri East & rank hospitals
    if (step === 1) {
      const origin = { address: 'Chakala, Andheri East', area: 'Andheri', lat: 19.1155, lng: 72.8615 };
      const reqs = {
        specialist: 'cardiologist',
        icuRequired: true,
        ventilatorRequired: true,
        bloodRequired: false,
        bloodGroup: null,
      };
      const matching = await matchHospitals({
        origin,
        emergencyType: 'Cardiac emergency',
        requirements: reqs,
        hospitals,
        trafficConditions: traffic,
      });
      const count = await Emergency.countDocuments();
      const emergency = await Emergency.create({
        emergencyId: `EMR-DEMO-${101 + count}`,
        location: origin,
        emergencyType: 'Cardiac emergency',
        severity: 'critical',
        requirements: reqs,
        status: 'pending_matching',
        recommendedHospitals: toRecommendationSnapshots(matching.all),
        timeline: [
          {
            event: 'simulation_step_1',
            actorRole: req.user.role,
            note: `Demo cardiac emergency created. Top match: ${matching.recommended?.hospitalName}.`,
          },
        ],
      });
      emitEmergencyCreated({ emergency, matching });
      return res.status(200).json({ success: true, step, emergency, matching });
    }

    // Find latest demo emergency
    const emergency = req.body?.emergencyId
      ? await Emergency.findById(req.body.emergencyId)
      : await Emergency.findOne({ isDemo: true }).sort({ createdAt: -1 });

    if (!emergency) {
      return res.status(400).json({
        success: false,
        error: 'No active demo emergency found. Run step 1 first.',
      });
    }

    // Step 2: Re-run matching / show recommendation explanation
    if (step === 2) {
      const matching = await matchHospitals({
        origin: emergency.location,
        emergencyType: emergency.emergencyType,
        requirements: emergency.requirements,
        hospitals,
        trafficConditions: traffic,
        declinedHospitalIds: emergency.declinedHospitalIds || [],
      });
      emergency.recommendedHospitals = toRecommendationSnapshots(matching.all);
      await emergency.save();
      return res.status(200).json({ success: true, step, emergency, matching });
    }

    // Step 3: Send pre-alert to CityCare
    if (step === 3) {
      const route = await calculateRoute(emergency.location, cityCare.coordinates, traffic);
      emergency.preAlert = {
        hospitalId: cityCare._id,
        status: 'pending',
        sentAt: new Date(),
        respondedAt: null,
        declineReason: null,
      };
      emergency.status = 'pre_alert_sent';
      emergency.routeInfo = {
        distanceKm: route.distanceKm,
        etaMinutes: route.etaMinutes,
        trafficNote: route.trafficNote,
        isFallback: route.isFallback,
        geometry: route.geometry,
        altGeometry: route.altGeometry,
      };
      await emergency.save();
      emitHospitalPreAlert({
        emergency,
        hospitalId: cityCare._id,
        hospitalName: cityCare.name,
      });
      return res.status(200).json({ success: true, step, emergency });
    }

    // Step 4: CityCare accepts pre-alert
    if (step === 4) {
      emergency.preAlert.status = 'accepted';
      emergency.preAlert.respondedAt = new Date();
      emergency.assignedHospital = cityCare._id;
      emergency.status = 'accepted';
      await emergency.save();
      emitHospitalAccepted({
        emergency,
        hospitalId: cityCare._id,
        hospitalName: cityCare.name,
      });
      return res.status(200).json({ success: true, step, emergency });
    }

    // Step 5: Assign AMB-101
    if (step === 5) {
      emergency.assignedAmbulance = amb101._id;
      emergency.status = 'ambulance_assigned';
      amb101.assignedEmergency = emergency._id;
      amb101.destinationHospital = cityCare._id;
      amb101.status = 'dispatched';
      await Promise.all([emergency.save(), amb101.save()]);
      emitAmbulanceAssigned({ emergency, ambulance: amb101, hospital: cityCare });
      return res.status(200).json({ success: true, step, emergency, ambulance: amb101 });
    }

    // Step 6: Simulate CityCare losing ICU beds -> flag reassignment & emit
    if (step === 6) {
      cityCare.resources.availableIcuBeds = 0;
      cityCare.readinessStatus = 'unavailable';
      cityCare.lastUpdated = new Date();
      await cityCare.save();
      const affected = await handleHospitalCapacityDrop(cityCare);
      emitHospitalAvailabilityUpdated({
        hospital: enrichHospitalReadiness(cityCare),
        affectedEmergencies: affected,
      });
      const updated = await Emergency.findById(emergency._id);
      return res.status(200).json({ success: true, step, emergency: updated, affected });
    }

    // Step 7: Pick top alternative & send pre-alert
    if (step === 7) {
      const altSnap = emergency.recommendedHospitals.find(
        (r) => r.recommendationStatus === 'recommended' && r.eligible
      );
      const altHosp = altSnap ? hospitals.find((h) => h._id.toString() === altSnap.hospitalId.toString()) : null;
      if (!altHosp) {
        return res.status(400).json({
          success: false,
          error: 'No eligible alternative hospital available.',
        });
      }
      emergency.preAlert = {
        hospitalId: altHosp._id,
        status: 'accepted',
        sentAt: new Date(),
        respondedAt: new Date(),
        declineReason: null,
      };
      emergency.status = 'accepted';
      await emergency.save();
      emitHospitalPreAlert({ emergency, hospitalId: altHosp._id, hospitalName: altHosp.name });
      emitHospitalAccepted({ emergency, hospitalId: altHosp._id, hospitalName: altHosp.name });
      return res.status(200).json({ success: true, step, emergency, alternativeHospital: altHosp.name });
    }

    // Step 8: Confirm reassignment to alternative hospital & notify ambulance
    const newHosp = emergency.preAlert?.hospitalId
      ? await Hospital.findById(emergency.preAlert.hospitalId)
      : null;
    if (!newHosp) {
      return res.status(400).json({
        success: false,
        error: 'No accepted alternative hospital found for reassignment. Run step 7 first.',
      });
    }
    const prevId = emergency.assignedHospital;
    const route = await calculateRoute(emergency.location, newHosp.coordinates, traffic);
    emergency.assignedHospital = newHosp._id;
    emergency.status = 'ambulance_assigned';
    emergency.routeInfo = {
      distanceKm: route.distanceKm,
      etaMinutes: route.etaMinutes,
      trafficNote: route.trafficNote,
      isFallback: route.isFallback,
      geometry: route.geometry,
      altGeometry: route.altGeometry,
    };
    amb101.destinationHospital = newHosp._id;
    await Promise.all([emergency.save(), amb101.save()]);
    emitDestinationChanged({
      emergency,
      ambulance: amb101,
      previousHospitalId: prevId,
      newHospital: newHosp,
    });
    return res.status(200).json({ success: true, step: 8, emergency, newHospital: newHosp.name });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/simulation/reset
 * Safely restores ONLY demo dataset (15 hospitals, 6 ambulances, 4 traffic corridors)
 * and clears demo emergencies. NEVER deletes demo User accounts or config.
 */
export async function resetSimulation(_req, res, next) {
  try {
    // 1. Restore hospitals by code
    const hospitalsData = buildHospitalsSeed();
    for (const h of hospitalsData) {
      await Hospital.findOneAndUpdate(
        { code: h.code },
        { $set: h },
        { upsert: true, runValidators: true }
      );
    }

    // 2. Restore ambulances by ambulanceId
    for (const a of AMBULANCES_SEED) {
      await Ambulance.findOneAndUpdate(
        { ambulanceId: a.ambulanceId },
        { $set: a },
        { upsert: true, runValidators: true }
      );
    }

    // 3. Restore default traffic conditions by corridorId
    for (const t of TRAFFIC_CONDITIONS_SEED) {
      await TrafficCondition.findOneAndUpdate(
        { corridorId: t.corridorId },
        { $set: t },
        { upsert: true, runValidators: true }
      );
    }

    // 4. Delete ONLY demo emergencies (NEVER delete User accounts!)
    const deleted = await Emergency.deleteMany({ isDemo: true });

    const summary = {
      hospitalsRestored: hospitalsData.length,
      ambulancesRestored: AMBULANCES_SEED.length,
      trafficRestored: TRAFFIC_CONDITIONS_SEED.length,
      demoEmergenciesCleared: deleted.deletedCount,
      userAccountsPreserved: true,
    };

    emitDemoReset(summary);

    return res.status(200).json({
      success: true,
      summary,
    });
  } catch (err) {
    return next(err);
  }
}

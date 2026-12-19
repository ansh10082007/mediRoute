import Hospital from '../models/Hospital.js';
import {
  deriveReadinessStatus,
  enrichHospitalReadiness,
} from '../services/readinessService.js';
import { handleHospitalCapacityDrop } from '../services/preAlertService.js';
import { emitHospitalAvailabilityUpdated } from '../socket/socketHandler.js';

function parseNullableCount(value, fieldName) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  if (!Number.isFinite(num) || num < 0 || !Number.isInteger(num)) {
    const err = new Error(`${fieldName} must be a non-negative integer or null (unknown).`);
    err.status = 400;
    throw err;
  }
  return num;
}

function parseNullableBoolean(value, fieldName) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'boolean') {
    const err = new Error(`${fieldName} must be true, false, or null (unknown).`);
    err.status = 400;
    throw err;
  }
  return value;
}

/**
 * GET /api/hospitals
 * Dispatcher & ambulance see all fictional hospitals with computed readiness;
 * hospital staff only see their assigned hospital.
 */
export async function getHospitals(req, res, next) {
  try {
    const query = {};
    if (req.user.role === 'hospital') {
      const assignedId = req.user.hospitalId?._id || req.user.hospitalId;
      if (!assignedId) {
        return res.status(200).json({ success: true, count: 0, hospitals: [] });
      }
      query._id = assignedId;
    }

    const docs = await Hospital.find(query).sort({ area: 1, name: 1 });
    const hospitals = docs.map((h) => enrichHospitalReadiness(h));

    return res.status(200).json({
      success: true,
      dataSource: 'SIMULATED DATA',
      count: hospitals.length,
      hospitals,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/hospitals/:id
 */
export async function getHospitalById(req, res, next) {
  try {
    const doc = await Hospital.findById(req.params.id);
    if (!doc) {
      return res.status(404).json({
        success: false,
        error: 'Hospital not found.',
      });
    }
    return res.status(200).json({
      success: true,
      hospital: enrichHospitalReadiness(doc),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/hospitals/:id/resources
 * Preserves unknown-safe modelling: null stays null, never coerced to 0 or available.
 * Flags any active emergencies affected by a loss of required capability.
 */
export async function updateHospitalResources(req, res, next) {
  try {
    const hospital = await Hospital.findById(req.params.id);
    if (!hospital) {
      return res.status(404).json({
        success: false,
        error: 'Hospital not found.',
      });
    }

    const { resources = {}, specialists = {} } = req.body || {};

    if ('totalIcuBeds' in resources) {
      hospital.resources.totalIcuBeds = parseNullableCount(
        resources.totalIcuBeds,
        'resources.totalIcuBeds'
      );
    }
    if ('availableIcuBeds' in resources) {
      hospital.resources.availableIcuBeds = parseNullableCount(
        resources.availableIcuBeds,
        'resources.availableIcuBeds'
      );
    }
    if ('ventilatorsAvailable' in resources) {
      hospital.resources.ventilatorsAvailable = parseNullableCount(
        resources.ventilatorsAvailable,
        'resources.ventilatorsAvailable'
      );
    }
    if ('bloodAvailable' in resources) {
      hospital.resources.bloodAvailable = parseNullableBoolean(
        resources.bloodAvailable,
        'resources.bloodAvailable'
      );
    }
    if (resources.bloodUnits && typeof resources.bloodUnits === 'object') {
      for (const group of ['O_neg', 'O_pos', 'A_pos', 'B_pos', 'AB_pos']) {
        if (group in resources.bloodUnits) {
          hospital.resources.bloodUnits[group] = parseNullableCount(
            resources.bloodUnits[group],
            `resources.bloodUnits.${group}`
          );
        }
      }
    }

    // Validate available ICU does not exceed known total ICU
    if (
      hospital.resources.totalIcuBeds !== null &&
      hospital.resources.availableIcuBeds !== null &&
      hospital.resources.availableIcuBeds > hospital.resources.totalIcuBeds
    ) {
      return res.status(400).json({
        success: false,
        error: 'Available ICU beds cannot exceed total ICU beds.',
      });
    }

    for (const spec of [
      'cardiologist',
      'neurosurgeon',
      'traumaTeam',
      'pulmonologist',
      'obstetrician',
    ]) {
      if (spec in specialists) {
        hospital.specialists[spec] = parseNullableCount(
          specialists[spec],
          `specialists.${spec}`
        );
      }
    }

    hospital.readinessStatus = deriveReadinessStatus(hospital);
    hospital.verificationStatus = 'confirmed';
    hospital.lastUpdated = new Date();

    await hospital.save();

    // Trigger re-recommendation on any active emergency whose requirements are no longer met
    const affectedEmergencies = await handleHospitalCapacityDrop(hospital);
    const enrichedHospital = enrichHospitalReadiness(hospital);

    emitHospitalAvailabilityUpdated({
      hospital: enrichedHospital,
      affectedEmergencies,
    });

    return res.status(200).json({
      success: true,
      hospital: enrichedHospital,
      affectedEmergencies,
    });
  } catch (err) {
    return next(err);
  }
}

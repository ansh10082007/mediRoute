import Ambulance from '../models/Ambulance.js';
import Emergency from '../models/Emergency.js';
import {
  emitAmbulanceStatusUpdated,
  emitEmergencyCompleted,
} from '../socket/socketHandler.js';

const ALLOWED_STATUSES = [
  'available',
  'dispatched',
  'en_route_to_patient',
  'patient_onboard',
  'en_route_to_hospital',
  'completed',
];

const EMERGENCY_STATUS_MAP = {
  dispatched: 'ambulance_assigned',
  en_route_to_patient: 'en_route_to_patient',
  patient_onboard: 'patient_onboard',
  en_route_to_hospital: 'en_route_to_hospital',
  completed: 'completed',
};

/**
 * GET /api/ambulances
 * Dispatcher sees all ambulances; ambulance crew sees only their assigned ambulance.
 */
export async function getAmbulances(req, res, next) {
  try {
    const query = {};
    if (req.user.role === 'ambulance') {
      const assignedId = req.user.ambulanceId?._id || req.user.ambulanceId;
      if (!assignedId) {
        return res.status(200).json({ success: true, count: 0, ambulances: [] });
      }
      query._id = assignedId;
    } else if (req.user.role !== 'dispatcher') {
      return res.status(403).json({
        success: false,
        error: 'Forbidden: hospital staff cannot list fleet ambulances.',
      });
    }

    const ambulances = await Ambulance.find(query)
      .populate('assignedEmergency', 'emergencyId emergencyType severity status location routeInfo preAlert')
      .populate('destinationHospital', 'code name area location coordinates readinessStatus')
      .sort({ ambulanceId: 1 });

    return res.status(200).json({
      success: true,
      dataSource: 'SIMULATED DATA',
      count: ambulances.length,
      ambulances,
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * PUT /api/ambulances/:id/status
 * Ambulance crews may ONLY update their own unit status (cannot override destination).
 */
export async function updateAmbulanceStatus(req, res, next) {
  try {
    const { status, location } = req.body || {};

    if (!ALLOWED_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        error: `Invalid status. Allowed: ${ALLOWED_STATUSES.join(', ')}`,
      });
    }

    const ambulance = await Ambulance.findById(req.params.id);
    if (!ambulance) {
      return res.status(404).json({ success: false, error: 'Ambulance not found.' });
    }

    if (req.user.role === 'ambulance') {
      const ownId = (req.user.ambulanceId?._id || req.user.ambulanceId)?.toString();
      if (!ownId || ownId !== ambulance._id.toString()) {
        return res.status(403).json({
          success: false,
          error: 'Forbidden: ambulance crews can only update their assigned ambulance.',
        });
      }
    }

    ambulance.status = status;

    if (location && typeof location.lat === 'number' && typeof location.lng === 'number') {
      ambulance.location.lat = location.lat;
      ambulance.location.lng = location.lng;
      if (location.label) ambulance.location.label = location.label;
    }

    let updatedEmergency = null;
    if (ambulance.assignedEmergency) {
      const emergency = await Emergency.findById(ambulance.assignedEmergency);
      if (emergency && EMERGENCY_STATUS_MAP[status]) {
        emergency.status = EMERGENCY_STATUS_MAP[status];
        emergency.timeline.push({
          event: `ambulance_${status}`,
          actorRole: req.user.role,
          note: `${ambulance.ambulanceId} status updated to ${status.replace(/_/g, ' ')}.`,
        });

        if (status === 'completed') {
          emergency.completedAt = new Date();
          ambulance.assignedEmergency = null;
          ambulance.destinationHospital = null;
        }

        await emergency.save();
        updatedEmergency = emergency;
      }
    }

    await ambulance.save();

    emitAmbulanceStatusUpdated({ ambulance, emergency: updatedEmergency });
    if (status === 'completed' && updatedEmergency) {
      emitEmergencyCompleted({ ambulance, emergency: updatedEmergency });
    }

    return res.status(200).json({
      success: true,
      ambulance,
      emergency: updatedEmergency,
    });
  } catch (err) {
    return next(err);
  }
}

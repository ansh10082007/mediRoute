import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { isDbConnected } from '../config/db.js';
import { AUTH_COOKIE_NAME } from '../middleware/authMiddleware.js';

let ioInstance = null;

function parseCookies(cookieHeader = '') {
  const cookies = {};
  if (!cookieHeader) return cookies;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      cookies[key] = decodeURIComponent(val);
    } catch {
      cookies[key] = val;
    }
  }
  return cookies;
}

/**
 * Initializes Socket.IO attached to the Express HTTP server.
 * Enforces HTTP-only JWT cookie authentication and room-level role scoping:
 *   - dispatcher -> role:dispatcher
 *   - hospital   -> hospital:<hospitalId>
 *   - ambulance  -> ambulance:<ambulanceId>
 */
export function initSocket(server, allowedOrigins = []) {
  ioInstance = new Server(server, {
    cors: {
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error(`Socket origin ${origin} not allowed by CORS`));
      },
      credentials: true,
    },
  });

  // Handshake JWT authentication
  ioInstance.use(async (socket, next) => {
    try {
      const secret = process.env.JWT_SECRET?.trim();
      if (!secret) {
        return next(new Error('Server JWT_SECRET not configured'));
      }

      const cookies = parseCookies(socket.handshake.headers?.cookie);
      const token = cookies[AUTH_COOKIE_NAME];
      if (!token) {
        return next(new Error('Unauthorized: missing auth cookie'));
      }

      let decoded;
      try {
        decoded = jwt.verify(token, secret);
      } catch {
        return next(new Error('Unauthorized: invalid or expired session'));
      }

      if (!isDbConnected()) {
        return next(new Error('Service unavailable: database not connected'));
      }

      const user = await User.findById(decoded.sub);
      if (!user) {
        return next(new Error('Unauthorized: user not found'));
      }

      socket.user = {
        id: user._id.toString(),
        role: user.role,
        hospitalId: user.hospitalId ? user.hospitalId.toString() : null,
        ambulanceId: user.ambulanceId ? user.ambulanceId.toString() : null,
      };
      return next();
    } catch (err) {
      return next(err);
    }
  });

  ioInstance.on('connection', (socket) => {
    const { role, hospitalId, ambulanceId } = socket.user || {};

    if (role === 'dispatcher') {
      socket.join('role:dispatcher');
    } else if (role === 'hospital' && hospitalId) {
      socket.join(`hospital:${hospitalId}`);
    } else if (role === 'ambulance' && ambulanceId) {
      socket.join(`ambulance:${ambulanceId}`);
    }

    socket.emit('connected', {
      role,
      hospitalId,
      ambulanceId,
      timestamp: new Date().toISOString(),
    });
  });

  return ioInstance;
}

export function getIO() {
  return ioInstance;
}

function safeEmit(rooms, event, payload) {
  if (!ioInstance) return;
  const targets = Array.isArray(rooms) ? rooms.filter(Boolean) : [rooms].filter(Boolean);
  if (targets.length === 0) return;
  let emitter = ioInstance;
  for (const room of targets) {
    emitter = emitter.to(room);
  }
  emitter.emit(event, payload);
}

// --- Required Domain Event Emitters (Section 10) ---

export function emitHospitalAvailabilityUpdated({ hospital, affectedEmergencies = [] }) {
  const hospitalId = (hospital._id || hospital.id)?.toString();
  safeEmit(['role:dispatcher', hospitalId ? `hospital:${hospitalId}` : null], 'hospitalAvailabilityUpdated', {
    hospital,
    affectedEmergencies,
    timestamp: new Date().toISOString(),
  });
}

export function emitEmergencyCreated({ emergency, matching }) {
  safeEmit('role:dispatcher', 'emergencyCreated', {
    emergency,
    recommendedHospital: matching?.recommended?.hospitalName || null,
    timestamp: new Date().toISOString(),
  });
}

export function emitHospitalPreAlert({ emergency, hospitalId, hospitalName }) {
  const hid = hospitalId?.toString();
  safeEmit([hid ? `hospital:${hid}` : null, 'role:dispatcher'], 'hospitalPreAlert', {
    emergency,
    hospitalId: hid,
    hospitalName,
    timestamp: new Date().toISOString(),
  });
}

export function emitHospitalAccepted({ emergency, hospitalId, hospitalName }) {
  const hid = hospitalId?.toString();
  safeEmit(['role:dispatcher', hid ? `hospital:${hid}` : null], 'hospitalAccepted', {
    emergency,
    hospitalId: hid,
    hospitalName,
    timestamp: new Date().toISOString(),
  });
}

export function emitHospitalDeclined({ emergency, hospitalId, hospitalName, reason, alternativeMatching }) {
  const hid = hospitalId?.toString();
  safeEmit(['role:dispatcher', hid ? `hospital:${hid}` : null], 'hospitalDeclined', {
    emergency,
    hospitalId: hid,
    hospitalName,
    reason,
    nextRecommended: alternativeMatching?.recommended?.hospitalName || null,
    timestamp: new Date().toISOString(),
  });
}

export function emitAmbulanceAssigned({ emergency, ambulance, hospital }) {
  const aid = (ambulance._id || ambulance.id)?.toString();
  const hid = (hospital._id || hospital.id)?.toString();
  safeEmit(
    ['role:dispatcher', aid ? `ambulance:${aid}` : null, hid ? `hospital:${hid}` : null],
    'ambulanceAssigned',
    {
      emergency,
      ambulance,
      hospital,
      timestamp: new Date().toISOString(),
    }
  );
}

export function emitDestinationChanged({ emergency, ambulance, previousHospitalId, newHospital }) {
  const aid = (ambulance._id || ambulance.id)?.toString();
  const newHid = (newHospital._id || newHospital.id)?.toString();
  const prevHid = previousHospitalId?.toString();
  safeEmit(
    [
      'role:dispatcher',
      aid ? `ambulance:${aid}` : null,
      newHid ? `hospital:${newHid}` : null,
      prevHid ? `hospital:${prevHid}` : null,
    ],
    'destinationChanged',
    {
      emergency,
      ambulance,
      previousHospitalId: prevHid || null,
      newHospital,
      timestamp: new Date().toISOString(),
    }
  );
}

export function emitAmbulanceStatusUpdated({ ambulance, emergency }) {
  const aid = (ambulance._id || ambulance.id)?.toString();
  const hid = (emergency?.assignedHospital?._id || emergency?.assignedHospital)?.toString();
  safeEmit(
    ['role:dispatcher', aid ? `ambulance:${aid}` : null, hid ? `hospital:${hid}` : null],
    'ambulanceStatusUpdated',
    {
      ambulance,
      emergency: emergency || null,
      timestamp: new Date().toISOString(),
    }
  );
}

export function emitEmergencyCompleted({ ambulance, emergency }) {
  const aid = (ambulance._id || ambulance.id)?.toString();
  const hid = (emergency?.assignedHospital?._id || emergency?.assignedHospital)?.toString();
  safeEmit(
    ['role:dispatcher', aid ? `ambulance:${aid}` : null, hid ? `hospital:${hid}` : null],
    'emergencyCompleted',
    {
      ambulance,
      emergency,
      timestamp: new Date().toISOString(),
    }
  );
}

export function emitTrafficUpdated({ conditions, updatedEmergencies = [], affectedAmbulanceIds = [] }) {
  const rooms = [
    'role:dispatcher',
    ...affectedAmbulanceIds.filter(Boolean).map((id) => `ambulance:${id.toString()}`),
  ];
  safeEmit(rooms, 'trafficUpdated', {
    conditions,
    updatedEmergencies,
    dataSource: 'SIMULATED DATA',
    timestamp: new Date().toISOString(),
  });
}

export function emitDemoReset(summary) {
  if (!ioInstance) return;
  ioInstance.emit('demoReset', {
    ...summary,
    timestamp: new Date().toISOString(),
  });
}

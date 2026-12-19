import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { isDbConnected } from '../config/db.js';

export const AUTH_COOKIE_NAME = 'mediroute_token';

/**
 * Ensures MongoDB is connected before serving DB-backed endpoints.
 */
export function requireDb(_req, res, next) {
  if (!isDbConnected()) {
    return res.status(503).json({
      success: false,
      error:
        'Database is not connected. Configure a valid MONGODB_URI in backend/.env and restart the server.',
    });
  }
  return next();
}

/**
 * Verifies JWT from the HTTP-only auth cookie and attaches req.user.
 */
export async function protect(req, res, next) {
  try {
    const secret = process.env.JWT_SECRET?.trim();
    if (!secret) {
      return res.status(500).json({
        success: false,
        error: 'JWT_SECRET is not configured on the server.',
      });
    }

    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (!token) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required. Please log in.',
      });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, secret);
    } catch {
      return res.status(401).json({
        success: false,
        error: 'Invalid or expired session. Please log in again.',
      });
    }

    if (!isDbConnected()) {
      return res.status(503).json({
        success: false,
        error:
          'Database is not connected. Unable to validate user session right now.',
      });
    }

    const user = await User.findById(decoded.sub)
      .populate('hospitalId', 'code name area location readinessStatus dataSource')
      .populate('ambulanceId', 'ambulanceId vehicleNumber crewName status location');

    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'Session user no longer exists. Please log in again.',
      });
    }

    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

export function getCookieOptions() {
  const isProd = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProd,
    sameSite: isProd ? 'none' : 'lax',
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
    path: '/',
  };
}

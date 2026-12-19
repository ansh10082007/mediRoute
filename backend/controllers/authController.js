import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { AUTH_COOKIE_NAME, getCookieOptions } from '../middleware/authMiddleware.js';
import { isDbConnected } from '../config/db.js';
import { getDemoHospitalAccounts } from '../data/seedData.js';

function sanitizeUser(user) {
  return {
    id: user._id,
    name: user.name,
    email: user.email,
    role: user.role,
    hospital: user.hospitalId || null,
    ambulance: user.ambulanceId || null,
    isDemo: user.isDemo,
  };
}

/**
 * POST /api/auth/login
 */
export async function login(req, res, next) {
  try {
    const secret = process.env.JWT_SECRET?.trim();
    if (!secret) {
      return res.status(500).json({
        success: false,
        error: 'JWT_SECRET is not configured on the server.',
      });
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Email and password are required.',
      });
    }

    const user = await User.findOne({ email })
      .select('+passwordHash')
      .populate('hospitalId', 'code name area location readinessStatus dataSource')
      .populate('ambulanceId', 'ambulanceId vehicleNumber crewName status location');

    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password.',
      });
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password.',
      });
    }

    const token = jwt.sign(
      { sub: user._id.toString(), role: user.role },
      secret,
      { expiresIn: '24h' }
    );

    res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions());

    return res.status(200).json({
      success: true,
      user: sanitizeUser(user),
    });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/logout
 */
export function logout(_req, res) {
  const options = getCookieOptions();
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: options.httpOnly,
    secure: options.secure,
    sameSite: options.sameSite,
    path: options.path,
  });

  return res.status(200).json({
    success: true,
    message: 'Logged out successfully.',
  });
}

/**
 * GET /api/auth/me
 */
export function getMe(req, res) {
  return res.status(200).json({
    success: true,
    user: sanitizeUser(req.user),
  });
}

/**
 * GET /api/auth/demo-hospitals
 * Returns non-sensitive fictional hospital demo login options (no passwords/resources).
 */
export async function getDemoHospitals(_req, res, next) {
  try {
    if (isDbConnected()) {
      const users = await User.find({ role: 'hospital', isDemo: true })
        .select('email hospitalId')
        .populate('hospitalId', 'code name area');

      const mapped = users
        .filter((u) => u.hospitalId)
        .map((u) => ({
          code: u.hospitalId.code,
          name: u.hospitalId.name,
          area: u.hospitalId.area,
          email: u.email,
        }))
        .sort((a, b) => {
          if (a.code === 'HOSP-CITYCARE') return -1;
          if (b.code === 'HOSP-CITYCARE') return 1;
          if (a.area !== b.area) return a.area.localeCompare(b.area);
          return a.name.localeCompare(b.name);
        });

      if (mapped.length > 0) {
        return res.status(200).json({
          success: true,
          source: 'database',
          hospitals: mapped,
        });
      }
    }

    return res.status(200).json({
      success: true,
      source: 'seed-metadata',
      hospitals: getDemoHospitalAccounts(),
    });
  } catch (err) {
    return next(err);
  }
}

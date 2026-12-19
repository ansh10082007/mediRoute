import 'dotenv/config';
import bcrypt from 'bcrypt';
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import User from './models/User.js';
import Hospital from './models/Hospital.js';
import Ambulance from './models/Ambulance.js';
import TrafficCondition from './models/TrafficCondition.js';
import {
  buildDemoUsersSeed,
  AMBULANCES_SEED,
  TRAFFIC_CONDITIONS_SEED,
  buildHospitalsSeed,
} from './data/seedData.js';

/**
 * Repeatable, idempotent seed script.
 * Safe to run multiple times without creating duplicate records.
 */
export async function runSeed({ closeConnection = false } = {}) {
  const status = await connectDB();
  if (!status.connected) {
    throw new Error(
      `Cannot seed database: ${status.reason}. Set MONGODB_URI in backend/.env first.`
    );
  }

  // 1. Hospitals (upsert by unique code)
  const hospitalsData = buildHospitalsSeed();
  const hospitalByCode = new Map();
  for (const h of hospitalsData) {
    const doc = await Hospital.findOneAndUpdate(
      { code: h.code },
      { $set: h },
      { upsert: true, new: true, runValidators: true }
    );
    hospitalByCode.set(doc.code, doc);
  }

  // 2. Ambulances (upsert by unique ambulanceId)
  const ambulanceByCode = new Map();
  for (const a of AMBULANCES_SEED) {
    const doc = await Ambulance.findOneAndUpdate(
      { ambulanceId: a.ambulanceId },
      { $set: a },
      { upsert: true, new: true, runValidators: true }
    );
    ambulanceByCode.set(doc.ambulanceId, doc);
  }

  // 3. Traffic conditions (upsert by unique corridorId)
  for (const t of TRAFFIC_CONDITIONS_SEED) {
    await TrafficCondition.findOneAndUpdate(
      { corridorId: t.corridorId },
      { $set: t },
      { upsert: true, new: true, runValidators: true }
    );
  }

  // 4. Demo user accounts (dispatcher, ambulance + all 15 hospitals; never deleted by Reset Demo)
  const demoUsersData = buildDemoUsersSeed(hospitalsData);
  for (const u of demoUsersData) {
    const passwordHash = await bcrypt.hash(u.passwordPlain, 10);
    const hospitalId = u.hospitalCode
      ? hospitalByCode.get(u.hospitalCode)?._id || null
      : null;
    const ambulanceId = u.ambulanceCode
      ? ambulanceByCode.get(u.ambulanceCode)?._id || null
      : null;

    await User.findOneAndUpdate(
      { email: u.email },
      {
        $set: {
          name: u.name,
          email: u.email,
          passwordHash,
          role: u.role,
          hospitalId,
          ambulanceId,
          isDemo: true,
        },
      },
      { upsert: true, new: true, runValidators: true }
    );
  }

  const summary = {
    hospitals: hospitalsData.length,
    ambulances: AMBULANCES_SEED.length,
    trafficConditions: TRAFFIC_CONDITIONS_SEED.length,
    demoUsers: demoUsersData.length,
  };

  console.log('[Seed] Completed idempotent seed:', summary);

  if (closeConnection) {
    await mongoose.disconnect();
  }

  return summary;
}

// Allow direct execution via `npm run seed`
const isDirectRun =
  process.argv[1] && process.argv[1].replace(/\\/g, '/').endsWith('/seed.js');

if (isDirectRun) {
  runSeed({ closeConnection: true }).catch((err) => {
    console.error('[Seed] Failed:', err.message);
    process.exit(1);
  });
}

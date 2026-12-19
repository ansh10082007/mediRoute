import mongoose from 'mongoose';

/**
 * Connects to MongoDB Atlas using process.env.MONGODB_URI.
 * Never hardcodes credentials or invents fallback connection strings.
 * Returns status object so Express can still expose /api/health if DB is not yet configured.
 */
export async function connectDB() {
  const uri = process.env.MONGODB_URI?.trim();

  if (!uri) {
    console.warn(
      '[DB] MONGODB_URI is not configured in backend/.env. Server running in unconfigured-DB mode (DB endpoints will return 503).'
    );
    return { connected: false, reason: 'MONGODB_URI not configured' };
  }

  try {
    await mongoose.connect(uri, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log(`[DB] Connected to MongoDB (${mongoose.connection.name})`);
    return { connected: true, reason: null };
  } catch (err) {
    console.error('[DB] MongoDB connection failed:', err.message);
    return { connected: false, reason: err.message };
  }
}

export function isDbConnected() {
  return mongoose.connection.readyState === 1;
}

export function getDbStatus() {
  const states = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  return {
    configured: Boolean(process.env.MONGODB_URI?.trim()),
    state: states[mongoose.connection.readyState] || 'unknown',
    connected: mongoose.connection.readyState === 1,
  };
}

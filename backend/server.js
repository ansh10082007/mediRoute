import 'dotenv/config';
import http from 'http';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { connectDB, getDbStatus } from './config/db.js';
import { initSocket } from './socket/socketHandler.js';
import authRoutes from './routes/authRoutes.js';
import hospitalRoutes from './routes/hospitalRoutes.js';
import emergencyRoutes from './routes/emergencyRoutes.js';
import ambulanceRoutes from './routes/ambulanceRoutes.js';
import simulationRoutes from './routes/simulationRoutes.js';

const app = express();
const server = http.createServer(app);

// Needed behind Render / Vercel reverse proxies for secure cookies
app.set('trust proxy', 1);

const allowedOrigins = (process.env.FRONTEND_URL || 'http://localhost:5173')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors({
    origin(origin, callback) {
      // Allow non-browser tools (curl, health checks) and configured origins
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      const err = new Error(`Origin ${origin} not allowed by CORS`);
      err.status = 403;
      return callback(err);
    },
    credentials: true,
  })
);

app.use(express.json());
app.use(cookieParser());

// Health check endpoint (works even before MongoDB Atlas URI is configured)
app.get('/api/health', (_req, res) => {
  res.status(200).json({
    success: true,
    service: 'MediRoute Backend API',
    phase: 'Phase 5 (Complete MVP)',
    environment: process.env.NODE_ENV || 'development',
    db: getDbStatus(),
    jwtConfigured: Boolean(process.env.JWT_SECRET?.trim()),
    timestamp: new Date().toISOString(),
  });
});

// API routes
app.use('/api/auth', authRoutes);
app.use('/api/hospitals', hospitalRoutes);
app.use('/api/emergencies', emergencyRoutes);
app.use('/api/ambulances', ambulanceRoutes);
app.use('/api/simulation', simulationRoutes);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    error: 'API route not found.',
  });
});

// Global error handler
app.use((err, _req, res, _next) => {
  const status = err.status || (err.name === 'CastError' ? 400 : 500);
  const message =
    err.name === 'CastError'
      ? 'Invalid identifier format.'
      : err.message || 'Internal server error.';

  if (process.env.NODE_ENV !== 'production') {
    console.error('[Server Error]', err);
  }

  res.status(status).json({
    success: false,
    error: status === 500 && process.env.NODE_ENV === 'production'
      ? 'Internal server error.'
      : message,
  });
});

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  if (!process.env.JWT_SECRET?.trim()) {
    console.warn(
      '[Auth] JWT_SECRET is not configured in backend/.env. Auth endpoints will return 500 until configured.'
    );
  }

  initSocket(server, allowedOrigins);
  await connectDB();

  server.listen(PORT, () => {
    console.log(`[Server] MediRoute backend listening on http://localhost:${PORT}`);
  });
}

startServer();

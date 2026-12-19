import { Router } from 'express';
import {
  login,
  logout,
  getMe,
  getDemoHospitals,
} from '../controllers/authController.js';
import { protect, requireDb } from '../middleware/authMiddleware.js';

const router = Router();

router.get('/demo-hospitals', getDemoHospitals);
router.post('/login', requireDb, login);
router.post('/logout', logout);
router.get('/me', protect, getMe);

export default router;

import { Router } from 'express';
import {
  getTrafficConditions,
  updateTrafficCondition,
  simulateHospitalUnavailable,
  runSimulation,
  resetSimulation,
} from '../controllers/simulationController.js';
import { protect, requireDb } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';

const router = Router();

router.use(protect, requireDb);

router.get(
  '/traffic',
  authorizeRoles('dispatcher', 'ambulance', 'hospital'),
  getTrafficConditions
);
router.post('/traffic', authorizeRoles('dispatcher'), updateTrafficCondition);
router.post('/unavailable', authorizeRoles('dispatcher'), simulateHospitalUnavailable);
router.post('/run', authorizeRoles('dispatcher'), runSimulation);
router.post('/reset', authorizeRoles('dispatcher'), resetSimulation);

export default router;

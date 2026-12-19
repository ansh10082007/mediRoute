import { Router } from 'express';
import {
  createEmergency,
  getEmergencies,
  getEmergencyById,
  recommendHospitals,
  sendPreAlert,
  respondToPreAlert,
  assignEmergency,
} from '../controllers/emergencyController.js';
import { protect, requireDb } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';

const router = Router();

router.use(protect, requireDb);

router.post('/', authorizeRoles('dispatcher'), createEmergency);
router.get('/', authorizeRoles('dispatcher', 'ambulance', 'hospital'), getEmergencies);
router.get('/:id', authorizeRoles('dispatcher', 'ambulance', 'hospital'), getEmergencyById);
router.post('/:id/recommend', authorizeRoles('dispatcher'), recommendHospitals);
router.post('/:id/pre-alert', authorizeRoles('dispatcher'), sendPreAlert);
router.post('/:id/respond', authorizeRoles('hospital', 'dispatcher'), respondToPreAlert);
router.post('/:id/assign', authorizeRoles('dispatcher'), assignEmergency);

export default router;

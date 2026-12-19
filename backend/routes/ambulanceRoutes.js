import { Router } from 'express';
import {
  getAmbulances,
  updateAmbulanceStatus,
} from '../controllers/ambulanceController.js';
import { protect, requireDb } from '../middleware/authMiddleware.js';
import { authorizeRoles } from '../middleware/roleMiddleware.js';

const router = Router();

router.use(protect, requireDb);

router.get('/', authorizeRoles('dispatcher', 'ambulance'), getAmbulances);
router.put('/:id/status', authorizeRoles('ambulance', 'dispatcher'), updateAmbulanceStatus);

export default router;

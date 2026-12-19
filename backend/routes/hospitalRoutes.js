import { Router } from 'express';
import {
  getHospitals,
  getHospitalById,
  updateHospitalResources,
} from '../controllers/hospitalController.js';
import { protect, requireDb } from '../middleware/authMiddleware.js';
import { authorizeRoles, enforceOwnHospital } from '../middleware/roleMiddleware.js';

const router = Router();

router.use(protect, requireDb);

router.get('/', authorizeRoles('dispatcher', 'ambulance', 'hospital'), getHospitals);
router.get(
  '/:id',
  authorizeRoles('dispatcher', 'ambulance', 'hospital'),
  enforceOwnHospital,
  getHospitalById
);
router.put(
  '/:id/resources',
  authorizeRoles('hospital', 'dispatcher'),
  enforceOwnHospital,
  updateHospitalResources
);

export default router;

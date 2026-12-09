import { Router } from 'express';
import {
  createCommission,
  getCommissions,
  updateCommissionStatus
} from '../controllers/commission.controller';
import { uploadReferenceImages } from '../controllers/serviceImage.controller';
import { MAX_REFERENCE_IMAGES } from '../utils/referenceImages';
import { imageArrayUpload } from '../utils/imageUpload';
import { requireAuth, requireRole } from '../middleware/auth.middleware';

const router = Router();

router.get('/', requireAuth, getCommissions);
router.post('/', requireAuth, requireRole('client'), createCommission);
router.post(
  '/references',
  requireAuth,
  requireRole('client'),
  imageArrayUpload(MAX_REFERENCE_IMAGES),
  uploadReferenceImages
);
router.patch('/:id/status', requireAuth, requireRole('artist', 'admin'), updateCommissionStatus);

export default router;

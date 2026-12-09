import { Router } from 'express';
import multer from 'multer';
import {
  createCommission,
  deliverCommission,
  getCommissions,
  updateCommissionStatus
} from '../controllers/commission.controller';
import { uploadReferenceImages } from '../controllers/serviceImage.controller';
import { MAX_REFERENCE_IMAGES } from '../utils/referenceImages';
import { imageArrayUpload } from '../utils/imageUpload';
import { requireAuth, requireRole } from '../middleware/auth.middleware';

const router = Router();
const deliveryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!file.mimetype.startsWith('image/')) {
      callback(new Error('Solo se permiten archivos de imagen.'));
      return;
    }
    callback(null, true);
  }
});
const manageCommissions = [requireAuth, requireRole('artist', 'admin')];

router.get('/', requireAuth, getCommissions);
router.post('/', requireAuth, requireRole('client'), createCommission);
router.post(
  '/references',
  requireAuth,
  requireRole('client'),
  imageArrayUpload(MAX_REFERENCE_IMAGES),
  uploadReferenceImages
);
router.patch('/:id/status', ...manageCommissions, updateCommissionStatus);
router.post('/:id/delivery', ...manageCommissions, (req, res, next) => {
  deliveryUpload.single('image')(req, res, (error) => {
    if (!error) {
      next();
      return;
    }
    const message = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE'
      ? 'La imagen de la obra debe pesar 5 MB o menos.'
      : error instanceof Error ? error.message : 'No se pudo procesar la imagen.';
    res.status(400).json({ error: message });
  });
}, deliverCommission);

export default router;

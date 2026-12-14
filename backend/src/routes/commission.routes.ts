import { Router } from 'express';
import multer from 'multer';
import rateLimit from 'express-rate-limit';
import {
  createCommission,
  deliverCommission,
  getCommissions,
  updateCommissionStatus
} from '../controllers/commission.controller';
import { uploadReferenceImages } from '../controllers/serviceImage.controller';
import { MAX_REFERENCE_IMAGES } from '../utils/referenceImages';
import { imageArrayUpload, MAX_IMAGE_BYTES } from '../utils/imageUpload';
import { requireAuth, requireRole } from '../middleware/auth.middleware';

// Router de las solicitudes de comisión.
const router = Router();
// Carga en memoria de la imagen final que entrega el artista.
const deliveryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1, fields: 1, fieldSize: 2048, parts: 3 },
  fileFilter: (_req, file, callback) => {
    if (!file.mimetype.startsWith('image/')) {
      callback(new Error('Solo se permiten archivos de imagen.'));
      return;
    }
    callback(null, true);
  }
});
// Cadena de permisos para las acciones del artista o del administrador.
const manageCommissions = [requireAuth, requireRole('artist', 'admin')];
// Límite de subidas por usuario para evitar abusos.
const uploadRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  keyGenerator: (_req, res) => String(res.locals.userId),
  standardHeaders: true,
  legacyHeaders: false
});

// Lista las comisiones visibles según el rol de la cuenta.
router.get('/', requireAuth, getCommissions);
// Crea una solicitud; solo los clientes pueden hacerlo.
router.post('/', requireAuth, requireRole('client'), createCommission);
// Sube las imágenes de referencia de una solicitud.
router.post(
  '/references',
  requireAuth,
  requireRole('client'),
  uploadRateLimit,
  imageArrayUpload(MAX_REFERENCE_IMAGES),
  uploadReferenceImages
);
// Cambia el estado de una comisión con transiciones permitidas.
router.patch('/:id/status', ...manageCommissions, updateCommissionStatus);
// Registra la entrega final y traduce los errores de Multer.
router.post('/:id/delivery', ...manageCommissions, uploadRateLimit, (req, res, next) => {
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

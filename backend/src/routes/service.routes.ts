import { Router } from 'express';
import {
  createService,
  getPublicService,
  listManageableServices,
  listPublicServices,
  updateService
} from '../controllers/serviceListing.controller';
import { uploadServiceImages } from '../controllers/serviceImage.controller';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.middleware';
import { imageArrayUpload } from '../utils/imageUpload';

// Router del catálogo de servicios.
const router = Router();
// Cadena de permisos para editar servicios.
const manageServices = [requireAuth, requireRole('artist', 'admin')];
// Lista los servicios activos del catálogo.
router.get('/', optionalAuth, listPublicServices);
// Lista los servicios editables, incluidos los ocultos.
router.get('/manage', ...manageServices, listManageableServices);
// Crea un servicio nuevo.
router.post('/', ...manageServices, createService);
// Actualiza un servicio existente.
router.put('/:id', ...manageServices, updateService);
// Sube hasta seis imágenes para un servicio.
router.post('/images', ...manageServices, imageArrayUpload(6), uploadServiceImages);
// Devuelve el detalle público de un servicio por su slug.
router.get('/:slug', optionalAuth, getPublicService);

export default router;

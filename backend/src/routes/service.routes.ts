import { Router, type RequestHandler } from 'express';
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

const router = Router();
const manageServices = [requireAuth, requireRole('artist', 'admin')];
const catalogCache: RequestHandler = (_req, res, next) => {
  res.vary('Authorization').set('Cache-Control', 'private, no-store');
  next();
};
const catalogViewer = [catalogCache, optionalAuth];

router.get('/', ...catalogViewer, listPublicServices);
router.get('/manage', ...manageServices, listManageableServices);
router.post('/', ...manageServices, createService);
router.put('/:id', ...manageServices, updateService);
router.post('/images', ...manageServices, imageArrayUpload(6), uploadServiceImages);
router.get('/:slug', ...catalogViewer, getPublicService);

export default router;

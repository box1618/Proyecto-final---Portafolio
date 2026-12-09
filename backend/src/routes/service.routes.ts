import { Router } from 'express';
import {
  createService,
  getPublicService,
  listManageableServices,
  listPublicServices,
  updateService
} from '../controllers/serviceListing.controller';
import { uploadServiceImages } from '../controllers/serviceImage.controller';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { imageArrayUpload } from '../utils/imageUpload';

const router = Router();
const manageServices = [requireAuth, requireRole('artist', 'admin')];

router.get('/', listPublicServices);
router.get('/manage', ...manageServices, listManageableServices);
router.post('/', ...manageServices, createService);
router.put('/:id', ...manageServices, updateService);
router.post('/images', ...manageServices, imageArrayUpload(6), uploadServiceImages);
router.get('/:slug', getPublicService);

export default router;

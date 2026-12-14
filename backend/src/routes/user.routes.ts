//archivo de rutas de usuario, define las rutas para el registro y el inicio de sesion de usuario

import { Router, type RequestHandler } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { registerUser, loginUser, getMyProfile, getPublicProfile, getStudioArtistProfile, listArtists, updateMyProfile } from '../controllers/user.controller';
import { updateMyAvatar, updateMyBanner } from '../controllers/profileAvatar.controller';
import { addPortfolioWork, deletePortfolioWork } from '../controllers/portfolio.controller';
import { requestPasswordReset, resetPassword } from '../controllers/passwordReset.controller';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.middleware';
import { MAX_IMAGE_BYTES } from '../utils/imageUpload';

const router = Router();
const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false
});
const passwordResetRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false
});
const profileImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
  fileFilter: (_req, file, callback) => {
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.mimetype)) {
      callback(new Error('La imagen debe estar en formato JPG, PNG, WebP o GIF.'));
      return;
    }
    callback(null, true);
  }
});

//esta funcion recibe la imagen del formulario con multer y responde un mensaje claro si no es valida
function handleProfileImageUpload(fieldName: 'avatar' | 'banner' | 'image'): RequestHandler {
  return (req, res, next) => {
    profileImageUpload.single(fieldName)(req, res, (error: unknown) => {
      if (!error) {
        next();
        return;
      }
      const message = error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE'
        ? 'La imagen debe pesar 5 MB o menos.'
        : error instanceof Error ? error.message : 'No se pudo procesar la imagen.';
      res.status(400).json({ error: message });
    });
  };
}

router.post('/register', authRateLimit, registerUser);
router.post('/login', authRateLimit, loginUser);
router.post('/password-reset/request', passwordResetRateLimit, requestPasswordReset);
router.post('/password-reset', passwordResetRateLimit, resetPassword);
router.get('/me', requireAuth, getMyProfile);
router.patch('/me', requireAuth, updateMyProfile);
router.post('/me/avatar', requireAuth, requireRole('client', 'artist', 'admin'), handleProfileImageUpload('avatar'), updateMyAvatar);
router.post('/me/banner', requireAuth, requireRole('artist', 'admin'), handleProfileImageUpload('banner'), updateMyBanner);
router.post('/me/portfolio', requireAuth, requireRole('artist', 'admin'), handleProfileImageUpload('image'), addPortfolioWork);
router.delete('/me/portfolio/:workId', requireAuth, requireRole('artist', 'admin'), deletePortfolioWork);
router.get('/artists', optionalAuth, listArtists);
router.get('/artist', optionalAuth, getStudioArtistProfile);
router.get('/:id', optionalAuth, getPublicProfile);

export default router;

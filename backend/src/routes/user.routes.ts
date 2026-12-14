// Rutas de usuario: registro, inicio de sesión y gestión del perfil.

import { Router, type RequestHandler } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import { registerUser, loginUser, getMyProfile, getPublicProfile, getStudioArtistProfile, listArtists, updateMyProfile } from '../controllers/user.controller';
import { updateMyAvatar, updateMyBanner } from '../controllers/profileAvatar.controller';
import { addPortfolioWork, deletePortfolioWork } from '../controllers/portfolio.controller';
import { requestPasswordReset, resetPassword } from '../controllers/passwordReset.controller';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.middleware';
import { MAX_IMAGE_BYTES } from '../utils/imageUpload';

// Router de cuentas, sesiones y perfiles.
const router = Router();
// Límite de intentos de registro e inicio de sesión.
const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false
});
// Límite de solicitudes de recuperación de contraseña.
const passwordResetRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: true,
  legacyHeaders: false
});
// Carga en memoria de fotos de perfil, banners y obras.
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

// Recibe la imagen del formulario con Multer y responde con un mensaje claro si no es válida.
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

// Registra una cuenta de cliente o artista.
router.post('/register', authRateLimit, registerUser);
// Inicia sesión y devuelve el token.
router.post('/login', authRateLimit, loginUser);
// Envía el enlace de recuperación por correo.
router.post('/password-reset/request', passwordResetRateLimit, requestPasswordReset);
// Cambia la contraseña usando el enlace del correo.
router.post('/password-reset', passwordResetRateLimit, resetPassword);
// Devuelve el perfil de la cuenta autenticada.
router.get('/me', requireAuth, getMyProfile);
// Guarda los cambios del perfil propio.
router.patch('/me', requireAuth, updateMyProfile);
// Actualiza la foto de perfil.
router.post('/me/avatar', requireAuth, requireRole('client', 'artist', 'admin'), handleProfileImageUpload('avatar'), updateMyAvatar);
// Actualiza el banner del artista.
router.post('/me/banner', requireAuth, requireRole('artist', 'admin'), handleProfileImageUpload('banner'), updateMyBanner);
// Agrega una obra al portafolio.
router.post('/me/portfolio', requireAuth, requireRole('artist', 'admin'), handleProfileImageUpload('image'), addPortfolioWork);
// Elimina una obra del portafolio.
router.delete('/me/portfolio/:workId', requireAuth, requireRole('artist', 'admin'), deletePortfolioWork);
// Lista artistas y administradores para la página de inicio.
router.get('/artists', optionalAuth, listArtists);
// Devuelve el perfil del artista principal del estudio.
router.get('/artist', optionalAuth, getStudioArtistProfile);
// Devuelve el perfil público de cualquier usuario.
router.get('/:id', optionalAuth, getPublicProfile);

export default router;

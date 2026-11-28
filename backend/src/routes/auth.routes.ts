import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { AuthController } from '../controllers/auth.controller';
import { AuthMiddleware } from '../middlewares/auth.middleware';
import { validate } from '../middlewares/validateData';
import { loginValidator, registerValidator } from '../validators/auth';

export class AuthRoutes {
  static get router(): Router {
    const router = Router();
    const authController = new AuthController();

    // Límite solo para login/registro (antes cubría todo /api/users y bloqueaba el perfil)
    const credentialsLimit = rateLimit({
      windowMs: 15 * 60 * 1000,
      limit: 10,
      standardHeaders: true,
      legacyHeaders: false,
      message: { error: 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.' }
    });

    router.post('/register', credentialsLimit, registerValidator, validate, authController.register);
    router.post('/login', credentialsLimit, loginValidator, validate, authController.login);
    router.get('/me', AuthMiddleware.requireAuth, authController.me);

    return router;
  }
}

// Rutas de perfil de usuario. El registro y el login están en auth.routes.ts
import { Router } from 'express';
import { UserController } from '../controllers/user.controller';
import { AuthMiddleware } from '../middlewares/auth.middleware';

export class UserRoutes {
  static get router(): Router {
    const router = Router();
    const userController = new UserController();

    router.get('/me', AuthMiddleware.requireAuth, userController.getMyProfile);
    router.patch('/me', AuthMiddleware.requireAuth, AuthMiddleware.requireRole('artist', 'admin'), userController.updateMyProfile);
    router.get('/:id', userController.getPublicProfile);

    return router;
  }
}

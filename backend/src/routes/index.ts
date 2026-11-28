import { Router } from 'express';
import { AuthRoutes } from './auth.routes';
import { CommissionRoutes } from './commission.routes';
import { UserRoutes } from './user.routes';

export class AppRoutes {
  static get router(): Router {
    const router = Router();

    router.use('/v1/auth', AuthRoutes.router);
    router.use('/v1/users', UserRoutes.router);
    router.use('/v1/commissions', CommissionRoutes.router);

    return router;
  }
}

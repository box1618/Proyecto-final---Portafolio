import { Router } from 'express';
import { CommissionController } from '../controllers/commission.controller';
import { AuthMiddleware } from '../middlewares/auth.middleware';

export class CommissionRoutes {
  static get router(): Router {
    const router = Router();
    const commissionController = new CommissionController();
    const { requireAuth, requireRole } = AuthMiddleware;

    router.get('/', requireAuth, commissionController.getCommissions);
    router.post('/', requireAuth, requireRole('client'), commissionController.createCommission);
    router.patch('/:id/status', requireAuth, requireRole('artist', 'admin'), commissionController.updateCommissionStatus);

    return router;
  }
}

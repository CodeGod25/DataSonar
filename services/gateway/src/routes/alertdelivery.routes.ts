import { Router } from 'express';
import { AlertDeliveryController } from '../controllers/alertdelivery.controller';
import { authenticate, authorize } from '../middleware/auth.middleware';

const router = Router();
const controller = new AlertDeliveryController();

router.use(authenticate);

router.get('/', controller.list);
router.post('/:id/resend', authorize('ADMIN', 'EDITOR'), controller.resend);

export default router;

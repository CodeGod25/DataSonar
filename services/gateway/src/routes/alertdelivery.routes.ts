import { Router } from 'express';
import { AlertDeliveryController } from '../controllers/alertdelivery.controller';
import { authenticate } from '../middleware/auth.middleware';

const router = Router();
const controller = new AlertDeliveryController();

router.use(authenticate);

router.get('/', controller.list);

export default router;

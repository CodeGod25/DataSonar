import { Router } from 'express';
import { MetricAlertController } from '../controllers/metricalert.controller';
import { authenticate, authorize } from '../middleware/auth.middleware';

const router = Router();
const controller = new MetricAlertController();

// All metric alert rule routes require authentication
router.use(authenticate);

router.get('/', controller.list);

router.post('/', authorize('ADMIN', 'EDITOR'), controller.create);
router.post('/:id/test', authorize('ADMIN', 'EDITOR'), controller.test);
router.patch('/:id', authorize('ADMIN', 'EDITOR'), controller.update);
router.delete('/:id', authorize('ADMIN', 'EDITOR'), controller.delete);

export default router;

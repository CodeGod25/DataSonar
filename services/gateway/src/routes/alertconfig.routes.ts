import { Router } from 'express';
import { AlertConfigController } from '../controllers/alertconfig.controller';
import { authenticate, authorize } from '../middleware/auth.middleware';

const router = Router();
const controller = new AlertConfigController();

// All alert config routes require authentication
router.use(authenticate);

router.get('/', controller.list);
router.get('/:id', controller.getById);

// Create/Update/Delete require EDITOR or ADMIN
router.post('/', authorize('ADMIN', 'EDITOR'), controller.create);
router.post('/:id/test', authorize('ADMIN', 'EDITOR'), controller.test);
router.patch('/:id', authorize('ADMIN', 'EDITOR'), controller.update);
router.delete('/:id', authorize('ADMIN', 'EDITOR'), controller.delete);

export default router;

import { Router } from 'express';
import { AuditController } from '../controllers/audit.controller';
import { authenticate, authorize } from '../middleware/auth.middleware';

const router = Router();
const controller = new AuditController();

router.use(authenticate);
router.use(authorize('ADMIN'));

router.get('/', controller.list);

export default router;

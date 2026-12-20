import { Router } from 'express';
import { UserController } from '../controllers/user.controller';
import { authenticate, authorize } from '../middleware/auth.middleware';

const router = Router();
const controller = new UserController();

router.use(authenticate);
router.use(authorize('ADMIN'));

router.get('/', controller.list);
router.patch('/:id', controller.update);

export default router;

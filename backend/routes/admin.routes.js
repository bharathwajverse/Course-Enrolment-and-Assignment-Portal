import { Router } from 'express';
import {
  createFaculty,
  getErrorLogs,
  getStats,
  listUsers,
  updateUserStatus,
} from '../controllers/admin.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireAdmin } from '../middleware/rbac.middleware.js';

export const adminRouter = Router();

adminRouter.use(authenticate, requireAdmin);

adminRouter.get('/stats', getStats);
adminRouter.get('/users', listUsers);
adminRouter.post('/faculty', createFaculty);
adminRouter.patch('/users/:userId/status', updateUserStatus);
adminRouter.get('/logs', getErrorLogs);

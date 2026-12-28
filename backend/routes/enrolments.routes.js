import { Router } from 'express';
import {
  createEnrolment,
  deleteEnrolment,
  getEnrolmentById,
  listEnrolments,
  updateEnrolment,
} from '../controllers/enrolments.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/rbac.middleware.js';

export const enrolmentsRouter = Router();

enrolmentsRouter.use(authenticate);

enrolmentsRouter.get('/', listEnrolments);
enrolmentsRouter.get('/:enrolmentId', getEnrolmentById);
enrolmentsRouter.post('/', requireRole('admin', 'student'), createEnrolment);
enrolmentsRouter.put('/:enrolmentId', requireRole('admin', 'student'), updateEnrolment);
enrolmentsRouter.patch('/:enrolmentId', requireRole('admin', 'student'), updateEnrolment);
enrolmentsRouter.delete('/:enrolmentId', requireRole('admin', 'student'), deleteEnrolment);

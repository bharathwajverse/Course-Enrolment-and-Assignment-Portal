import { Router } from 'express';
import {
  createAssignment,
  deleteAssignment,
  getAssignmentById,
  listAssignments,
  updateAssignment,
} from '../controllers/assignments.controller.js';
import { listSubmissions } from '../controllers/submissions.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/rbac.middleware.js';

export const assignmentsRouter = Router();

assignmentsRouter.use(authenticate);

assignmentsRouter.get('/', listAssignments);
assignmentsRouter.get('/:assignmentId', getAssignmentById);
assignmentsRouter.get('/:assignmentId/submissions', listSubmissions);
assignmentsRouter.post('/', requireRole('admin', 'faculty'), createAssignment);
assignmentsRouter.put('/:assignmentId', requireRole('admin', 'faculty'), updateAssignment);
assignmentsRouter.patch('/:assignmentId', requireRole('admin', 'faculty'), updateAssignment);
assignmentsRouter.delete('/:assignmentId', requireRole('admin', 'faculty'), deleteAssignment);

import { Router } from 'express';
import {
  createSubmission,
  deleteSubmission,
  downloadSubmissionFile,
  getSubmissionById,
  listSubmissions,
  replaceSubmission,
  uploadSubmissionMiddleware,
} from '../controllers/submissions.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/rbac.middleware.js';

export const submissionsRouter = Router();

submissionsRouter.use(authenticate);

submissionsRouter.get('/', listSubmissions);
submissionsRouter.get('/:submissionId', getSubmissionById);
submissionsRouter.get('/:submissionId/file', downloadSubmissionFile);
submissionsRouter.post(
  '/',
  requireRole('admin', 'student'),
  uploadSubmissionMiddleware,
  createSubmission
);
submissionsRouter.put(
  '/:submissionId',
  requireRole('admin', 'student'),
  uploadSubmissionMiddleware,
  replaceSubmission
);
submissionsRouter.patch(
  '/:submissionId',
  requireRole('admin', 'student'),
  uploadSubmissionMiddleware,
  replaceSubmission
);
submissionsRouter.delete('/:submissionId', requireRole('admin', 'student'), deleteSubmission);

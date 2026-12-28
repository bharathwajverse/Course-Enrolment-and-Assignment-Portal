import { Router } from 'express';
import {
  createGrade,
  deleteGrade,
  getGradeById,
  listGrades,
  updateGrade,
} from '../controllers/grades.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/rbac.middleware.js';

export const gradesRouter = Router();

gradesRouter.use(authenticate);

gradesRouter.get('/', listGrades);
gradesRouter.get('/:gradeId', getGradeById);
gradesRouter.post('/', requireRole('admin', 'faculty'), createGrade);
gradesRouter.put('/:gradeId', requireRole('admin', 'faculty'), updateGrade);
gradesRouter.patch('/:gradeId', requireRole('admin', 'faculty'), updateGrade);
gradesRouter.delete('/:gradeId', requireRole('admin', 'faculty'), deleteGrade);

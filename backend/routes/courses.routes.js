import { Router } from 'express';
import { listAssignments } from '../controllers/assignments.controller.js';
import {
  createCourse,
  deleteCourse,
  getCourseById,
  listCourses,
  updateCourse,
} from '../controllers/courses.controller.js';
import { listEnrolments } from '../controllers/enrolments.controller.js';
import { listGrades } from '../controllers/grades.controller.js';
import { listSubmissions } from '../controllers/submissions.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { requireRole } from '../middleware/rbac.middleware.js';
import { exportCourseGradebook } from '../streams/exportGradebook.stream.js';

export const coursesRouter = Router();

coursesRouter.use(authenticate);

coursesRouter.get('/', listCourses);
coursesRouter.get('/:courseId', getCourseById);
coursesRouter.post('/', requireRole('admin', 'faculty'), createCourse);
coursesRouter.put('/:courseId', requireRole('admin', 'faculty'), updateCourse);
coursesRouter.patch('/:courseId', requireRole('admin', 'faculty'), updateCourse);
coursesRouter.delete('/:courseId', requireRole('admin', 'faculty'), deleteCourse);

// Nested course sub-resources for clean UI fetching
coursesRouter.get('/:courseId/enrolments', listEnrolments);
coursesRouter.get('/:courseId/assignments', listAssignments);
coursesRouter.get('/:courseId/submissions', listSubmissions);
coursesRouter.get('/:courseId/grades', listGrades);

// Streaming CSV gradebook export (admin or course faculty)
coursesRouter.get('/:courseId/gradebook.csv', requireRole('admin', 'faculty'), exportCourseGradebook);

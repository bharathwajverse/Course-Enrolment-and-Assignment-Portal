import Assignment from '../models/Assignment.js';
import Course from '../models/Course.js';
import Enrolment from '../models/Enrolment.js';
import Grade from '../models/Grade.js';
import Submission from '../models/Submission.js';
import { createHttpError, getId, sendSuccess } from '../utils/http.js';
import {
  createAssignmentSchema,
  objectIdSchema,
  updateAssignmentSchema,
} from '../utils/validation.js';

function formatAssignment(doc) {
  const course = doc.course && typeof doc.course === 'object' ? doc.course : null;
  return {
    id: getId(doc),
    courseId: getId(doc.course),
    courseTitle: course?.title || '',
    title: doc.title,
    description: doc.description || '',
    dueAt: doc.dueAt,
    maxScore: doc.maxScore,
    isPastDue: new Date(doc.dueAt).getTime() <= Date.now(),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function listAssignments(req, res, next) {
  try {
    const filter = {};

    if (req.params.courseId) {
      const courseId = objectIdSchema.parse(req.params.courseId);
      const course = await Course.findById(courseId).select('_id faculty').lean();
      if (!course) return next(createHttpError(404, 'Course not found'));

      if (req.user.role === 'faculty' && getId(course.faculty) !== req.user.id) {
        return next(createHttpError(403, 'You can only view assignments for your own courses'));
      }
      if (req.user.role === 'student') {
        const enrolled = await Enrolment.exists({
          course: course._id,
          student: req.user.id,
          status: 'active',
        });
        if (!enrolled) {
          return next(createHttpError(403, 'Active enrolment is required to view assignments'));
        }
      }
      filter.course = course._id;
    } else if (req.user.role === 'faculty') {
      const courseIds = await Course.find({ faculty: req.user.id }).distinct('_id');
      filter.course = { $in: courseIds };
    } else if (req.user.role === 'student') {
      const courseIds = await Enrolment.find({
        student: req.user.id,
        status: 'active',
      }).distinct('course');
      filter.course = { $in: courseIds };
    }

    const rows = await Assignment.find(filter)
      .populate('course', 'title faculty')
      .sort({ dueAt: 1 })
      .lean();

    return sendSuccess(res, 200, rows.map(formatAssignment), 'Assignments retrieved');
  } catch (err) {
    return next(err);
  }
}

export async function getAssignmentById(req, res, next) {
  try {
    const assignmentId = objectIdSchema.parse(req.params.assignmentId);
    const doc = await Assignment.findById(assignmentId)
      .populate('course', 'title faculty')
      .lean();
    if (!doc) return next(createHttpError(404, 'Assignment not found'));

    if (req.user.role === 'faculty' && getId(doc.course?.faculty) !== req.user.id) {
      return next(createHttpError(403, 'You can only view assignments for your own courses'));
    }
    if (req.user.role === 'student') {
      const enrolled = await Enrolment.exists({
        course: doc.course._id,
        student: req.user.id,
        status: 'active',
      });
      if (!enrolled) {
        return next(createHttpError(403, 'Active enrolment is required to view this assignment'));
      }
    }

    return sendSuccess(res, 200, formatAssignment(doc), 'Assignment retrieved');
  } catch (err) {
    return next(err);
  }
}

export async function createAssignment(req, res, next) {
  try {
    const body = createAssignmentSchema.parse(req.body);
    const course = await Course.findById(body.courseId).select('_id title faculty').lean();
    if (!course) return next(createHttpError(404, 'Course not found'));

    if (req.user.role !== 'admin' && getId(course.faculty) !== req.user.id) {
      return next(createHttpError(403, 'You can only create assignments for your own courses'));
    }

    const created = await Assignment.create({
      course: course._id,
      title: body.title,
      description: body.description,
      dueAt: body.dueAt,
      maxScore: body.maxScore,
    });

    const populated = await Assignment.findById(created._id).populate('course', 'title').lean();
    return sendSuccess(res, 201, formatAssignment(populated), 'Assignment created');
  } catch (err) {
    return next(err);
  }
}

export async function updateAssignment(req, res, next) {
  try {
    const assignmentId = objectIdSchema.parse(req.params.assignmentId);
    const body = updateAssignmentSchema.parse(req.body);

    const assignment = await Assignment.findById(assignmentId).populate('course', 'title faculty');
    if (!assignment) return next(createHttpError(404, 'Assignment not found'));

    if (req.user.role !== 'admin' && getId(assignment.course?.faculty) !== req.user.id) {
      return next(createHttpError(403, 'You can only update assignments for your own courses'));
    }

    if (body.maxScore !== undefined && body.maxScore < assignment.maxScore) {
      const subIds = await Submission.find({ assignment: assignment._id }).distinct('_id');
      if (subIds.length > 0) {
        const higherGrade = await Grade.exists({
          submission: { $in: subIds },
          score: { $gt: body.maxScore },
        });
        if (higherGrade) {
          return next(
            createHttpError(409, 'Existing grade exceeds the proposed maximum score')
          );
        }
      }
    }

    Object.assign(assignment, body);
    await assignment.save();

    const populated = await Assignment.findById(assignment._id).populate('course', 'title').lean();
    return sendSuccess(res, 200, formatAssignment(populated), 'Assignment updated');
  } catch (err) {
    return next(err);
  }
}

export async function deleteAssignment(req, res, next) {
  try {
    const assignmentId = objectIdSchema.parse(req.params.assignmentId);
    const assignment = await Assignment.findById(assignmentId).populate('course', 'faculty').lean();
    if (!assignment) return next(createHttpError(404, 'Assignment not found'));

    if (req.user.role !== 'admin' && getId(assignment.course?.faculty) !== req.user.id) {
      return next(createHttpError(403, 'You can only delete assignments for your own courses'));
    }

    const hasSub = await Submission.exists({ assignment: assignment._id });
    if (hasSub) {
      return next(createHttpError(409, 'Remove dependent submissions before deleting this assignment'));
    }

    await Assignment.deleteOne({ _id: assignmentId });
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
}

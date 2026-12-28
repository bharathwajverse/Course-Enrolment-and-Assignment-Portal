import Assignment from '../models/Assignment.js';
import Course from '../models/Course.js';
import Grade from '../models/Grade.js';
import Submission from '../models/Submission.js';
import { createHttpError, getId, sendSuccess } from '../utils/http.js';
import {
  createGradeSchema,
  objectIdSchema,
  updateGradeSchema,
} from '../utils/validation.js';

function formatGrade(doc) {
  const sub = doc.submission && typeof doc.submission === 'object' ? doc.submission : null;
  const assignment = sub?.assignment && typeof sub.assignment === 'object' ? sub.assignment : null;
  const student = sub?.student && typeof sub.student === 'object' ? sub.student : null;
  return {
    id: getId(doc),
    submissionId: getId(doc.submission),
    assignmentId: assignment ? getId(assignment) : '',
    assignmentTitle: assignment?.title || '',
    maxScore: assignment?.maxScore ?? null,
    courseId: assignment?.course ? getId(assignment.course) : '',
    studentId: student ? getId(student) : '',
    studentName: student?.name || '',
    studentEmail: student?.email || '',
    score: doc.score,
    feedback: doc.feedback || '',
    gradedBy: getId(doc.gradedBy),
    gradedAt: doc.gradedAt,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

const POPULATE_GRADE = {
  path: 'submission',
  select: 'assignment student fileName submittedAt',
  populate: [
    { path: 'assignment', select: 'title course maxScore' },
    { path: 'student', select: 'name email' },
  ],
};

export async function listGrades(req, res, next) {
  try {
    const filter = {};

    if (req.params.courseId) {
      const courseId = objectIdSchema.parse(req.params.courseId);
      const course = await Course.findById(courseId).select('_id faculty').lean();
      if (!course) return next(createHttpError(404, 'Course not found'));
      if (req.user.role === 'faculty' && getId(course.faculty) !== req.user.id) {
        return next(createHttpError(403, 'You can only view grades for your own courses'));
      }
      const assignmentIds = await Assignment.find({ course: course._id }).distinct('_id');
      const subFilter = { assignment: { $in: assignmentIds } };
      if (req.user.role === 'student') subFilter.student = req.user.id;
      const subIds = await Submission.find(subFilter).distinct('_id');
      filter.submission = { $in: subIds };
    } else if (req.user.role === 'student') {
      const subIds = await Submission.find({ student: req.user.id }).distinct('_id');
      filter.submission = { $in: subIds };
    } else if (req.user.role === 'faculty') {
      const courseIds = await Course.find({ faculty: req.user.id }).distinct('_id');
      const assignmentIds = await Assignment.find({ course: { $in: courseIds } }).distinct('_id');
      const subIds = await Submission.find({ assignment: { $in: assignmentIds } }).distinct('_id');
      filter.submission = { $in: subIds };
    }

    const rows = await Grade.find(filter)
      .populate(POPULATE_GRADE)
      .sort({ gradedAt: -1 })
      .lean();

    return sendSuccess(res, 200, rows.map(formatGrade), 'Grades retrieved');
  } catch (err) {
    return next(err);
  }
}

export async function getGradeById(req, res, next) {
  try {
    const gradeId = objectIdSchema.parse(req.params.gradeId);
    const doc = await Grade.findById(gradeId).populate(POPULATE_GRADE).lean();
    if (!doc) return next(createHttpError(404, 'Grade not found'));

    const course = doc.submission?.assignment?.course
      ? await Course.findById(doc.submission.assignment.course).select('faculty').lean()
      : null;

    if (req.user.role === 'student' && getId(doc.submission?.student) !== req.user.id) {
      return next(createHttpError(403, 'You can only view your own grades'));
    }
    if (req.user.role === 'faculty' && getId(course?.faculty) !== req.user.id) {
      return next(createHttpError(403, 'You can only view grades for your own courses'));
    }

    return sendSuccess(res, 200, formatGrade(doc), 'Grade retrieved');
  } catch (err) {
    return next(err);
  }
}

/**
 * Validate the input, limit grading to admins or the course owner, and enforce
 * the assignment-specific maximum score in addition to the schema bounds.
 * A unique submission reference prevents recording a second grade.
 */
export async function createGrade(req, res, next) {
  try {
    const body = createGradeSchema.parse(req.body);
    const submission = await Submission.findById(body.submissionId)
      .populate({
        path: 'assignment',
        select: 'course maxScore title',
        populate: { path: 'course', select: 'faculty' },
      })
      .lean();
    if (!submission) return next(createHttpError(404, 'Submission not found'));

    if (
      req.user.role !== 'admin' &&
      getId(submission.assignment?.course?.faculty) !== req.user.id
    ) {
      return next(createHttpError(403, 'You can only grade submissions in your own courses'));
    }

    if (body.score > submission.assignment.maxScore) {
      return next(
        createHttpError(
          409,
          `Score cannot exceed assignment maximum (${submission.assignment.maxScore})`
        )
      );
    }

    const exists = await Grade.exists({ submission: submission._id });
    if (exists) {
      return next(createHttpError(409, 'This submission has already been graded'));
    }

    const created = await Grade.create({
      submission: submission._id,
      score: body.score,
      feedback: body.feedback,
      gradedBy: req.user.id,
      gradedAt: new Date(),
    });

    const populated = await Grade.findById(created._id).populate(POPULATE_GRADE).lean();
    return sendSuccess(res, 201, formatGrade(populated), 'Grade recorded');
  } catch (err) {
    if (err?.code === 11000) {
      err.publicMessage = 'This submission has already been graded';
    }
    return next(err);
  }
}

/**
 * Apply only provided score/feedback fields and preserve omitted fields.
 * A changed score must remain within the current assignment maximum.
 */
export async function updateGrade(req, res, next) {
  try {
    const gradeId = objectIdSchema.parse(req.params.gradeId);
    const body = updateGradeSchema.parse(req.body);

    const grade = await Grade.findById(gradeId).populate({
      path: 'submission',
      select: 'assignment',
      populate: {
        path: 'assignment',
        select: 'course maxScore',
        populate: { path: 'course', select: 'faculty' },
      },
    });
    if (!grade) return next(createHttpError(404, 'Grade not found'));

    if (
      req.user.role !== 'admin' &&
      getId(grade.submission?.assignment?.course?.faculty) !== req.user.id
    ) {
      return next(createHttpError(403, 'You can only update grades in your own courses'));
    }

    if (body.score !== undefined && body.score > grade.submission.assignment.maxScore) {
      return next(
        createHttpError(
          409,
          `Score cannot exceed assignment maximum (${grade.submission.assignment.maxScore})`
        )
      );
    }

    if (body.score !== undefined) grade.score = body.score;
    if (body.feedback !== undefined) grade.feedback = body.feedback;
    grade.gradedBy = req.user.id;
    grade.gradedAt = new Date();
    await grade.save();

    const populated = await Grade.findById(grade._id).populate(POPULATE_GRADE).lean();
    return sendSuccess(res, 200, formatGrade(populated), 'Grade updated');
  } catch (err) {
    return next(err);
  }
}

export async function deleteGrade(req, res, next) {
  try {
    const gradeId = objectIdSchema.parse(req.params.gradeId);
    const grade = await Grade.findById(gradeId)
      .populate({
        path: 'submission',
        select: 'assignment',
        populate: {
          path: 'assignment',
          select: 'course',
          populate: { path: 'course', select: 'faculty' },
        },
      })
      .lean();
    if (!grade) return next(createHttpError(404, 'Grade not found'));

    if (
      req.user.role !== 'admin' &&
      getId(grade.submission?.assignment?.course?.faculty) !== req.user.id
    ) {
      return next(createHttpError(403, 'You can only delete grades in your own courses'));
    }

    await Grade.deleteOne({ _id: gradeId });
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
}

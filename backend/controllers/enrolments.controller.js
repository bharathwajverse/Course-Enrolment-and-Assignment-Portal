import mongoose from 'mongoose';
import Assignment from '../models/Assignment.js';
import Course from '../models/Course.js';
import Enrolment from '../models/Enrolment.js';
import Submission from '../models/Submission.js';
import User from '../models/User.js';
import { createHttpError, getId, sendSuccess } from '../utils/http.js';
import {
  createEnrolmentSchema,
  objectIdSchema,
  updateEnrolmentSchema,
} from '../utils/validation.js';

function formatEnrolment(doc) {
  const course = doc.course && typeof doc.course === 'object' ? doc.course : null;
  const student = doc.student && typeof doc.student === 'object' ? doc.student : null;
  return {
    id: getId(doc),
    courseId: getId(doc.course),
    courseTitle: course?.title || '',
    department: course?.department || '',
    studentId: getId(doc.student),
    studentName: student?.name || '',
    studentEmail: student?.email || '',
    status: doc.status,
    enrolledAt: doc.enrolledAt,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

// GET /api/enrolments — JOIN 2: enrolments + course + student
export async function listEnrolments(req, res, next) {
  try {
    const filter = {};
    if (req.params.courseId) {
      const courseId = objectIdSchema.parse(req.params.courseId);
      const course = await Course.findById(courseId).select('_id faculty').lean();
      if (!course) return next(createHttpError(404, 'Course not found'));
      if (req.user.role === 'faculty' && getId(course.faculty) !== req.user.id) {
        return next(createHttpError(403, 'You can only view enrolments for your own courses'));
      }
      filter.course = course._id;
      if (req.user.role === 'student') {
        filter.student = req.user.id;
      }
    } else if (req.user.role === 'student') {
      filter.student = req.user.id;
    } else if (req.user.role === 'faculty') {
      const ownedIds = await Course.find({ faculty: req.user.id }).distinct('_id');
      filter.course = { $in: ownedIds };
    }

    const rows = await Enrolment.find(filter)
      .populate('course', 'title department faculty')
      .populate('student', 'name email')
      .sort({ createdAt: -1 })
      .lean();

    return sendSuccess(res, 200, rows.map(formatEnrolment), 'Enrolments retrieved');
  } catch (err) {
    return next(err);
  }
}

export async function getEnrolmentById(req, res, next) {
  try {
    const enrolmentId = objectIdSchema.parse(req.params.enrolmentId);
    const doc = await Enrolment.findById(enrolmentId)
      .populate('course', 'title department faculty')
      .populate('student', 'name email')
      .lean();
    if (!doc) return next(createHttpError(404, 'Enrolment not found'));

    if (req.user.role === 'student' && getId(doc.student) !== req.user.id) {
      return next(createHttpError(403, 'You can only view your own enrolments'));
    }
    if (req.user.role === 'faculty' && getId(doc.course?.faculty) !== req.user.id) {
      return next(createHttpError(403, 'You can only view enrolments for your own courses'));
    }
    return sendSuccess(res, 200, formatEnrolment(doc), 'Enrolment retrieved');
  } catch (err) {
    return next(err);
  }
}

export async function createEnrolment(req, res, next) {
  const session = await mongoose.startSession();
  try {
    const body = createEnrolmentSchema.parse(req.body);
    let studentId = body.studentId;

    if (req.user.role === 'student') {
      if (studentId && studentId !== req.user.id) {
        return next(createHttpError(403, 'Students can only enrol themselves'));
      }
      studentId = req.user.id;
    } else if (!studentId) {
      return next(createHttpError(400, 'studentId is required when enrolling as admin'));
    }

    const student = await User.findById(studentId).select('_id role').lean();
    if (!student) return next(createHttpError(404, 'Student account not found'));
    if (student.role !== 'student') {
      return next(createHttpError(400, 'studentId must reference a student account'));
    }

    // Run duplicate and seat-capacity checks atomically inside a MongoDB transaction
    // so concurrent requests cannot overbook the last seat or double-enrol a student.
    let createdId;
    await session.withTransaction(async () => {
      const course = await Course.findById(body.courseId).session(session);
      if (!course) throw createHttpError(404, 'Course not found');

      // Backed by the unique { course: 1, student: 1 } index on Enrolment
      const existing = await Enrolment.findOne({ course: course._id, student: student._id }).session(session);
      if (existing) throw createHttpError(409, 'Student is already enrolled in this course');

      if (body.status === 'active') {
        const activeCount = await Enrolment.countDocuments({
          course: course._id,
          status: 'active',
        }).session(session);
        if (activeCount >= course.capacity) {
          throw createHttpError(409, 'Course has no seats left');
        }
      }

      const [doc] = await Enrolment.create(
        [{ course: course._id, student: student._id, status: body.status, enrolledAt: new Date() }],
        { session }
      );
      createdId = doc._id;
    });

    const populated = await Enrolment.findById(createdId)
      .populate('course', 'title department')
      .populate('student', 'name email')
      .lean();

    return sendSuccess(res, 201, formatEnrolment(populated), 'Enrolment created');
  } catch (err) {
    if (err?.code === 11000) {
      err.publicMessage = 'Student is already enrolled in this course';
    }
    return next(err);
  } finally {
    await session.endSession();
  }
}

export async function updateEnrolment(req, res, next) {
  try {
    const enrolmentId = objectIdSchema.parse(req.params.enrolmentId);
    const body = updateEnrolmentSchema.parse(req.body);

    const enrolment = await Enrolment.findById(enrolmentId);
    if (!enrolment) return next(createHttpError(404, 'Enrolment not found'));

    if (req.user.role === 'student' && getId(enrolment.student) !== req.user.id) {
      return next(createHttpError(403, 'You can only update your own enrolment'));
    }

    // Re-check seat capacity when reactivating a previously withdrawn enrolment
    if (body.status === 'active' && enrolment.status !== 'active') {
      const course = await Course.findById(enrolment.course).lean();
      const activeCount = await Enrolment.countDocuments({
        course: enrolment.course,
        status: 'active',
      });
      if (activeCount >= course.capacity) {
        return next(createHttpError(409, 'Course has no seats left'));
      }
    }

    enrolment.status = body.status;
    await enrolment.save();

    const populated = await Enrolment.findById(enrolment._id)
      .populate('course', 'title department')
      .populate('student', 'name email')
      .lean();
    return sendSuccess(res, 200, formatEnrolment(populated), 'Enrolment updated');
  } catch (err) {
    return next(err);
  }
}

export async function deleteEnrolment(req, res, next) {
  try {
    const enrolmentId = objectIdSchema.parse(req.params.enrolmentId);
    const enrolment = await Enrolment.findById(enrolmentId).lean();
    if (!enrolment) return next(createHttpError(404, 'Enrolment not found'));

    if (req.user.role === 'student' && getId(enrolment.student) !== req.user.id) {
      return next(createHttpError(403, 'You can only delete your own enrolment'));
    }

    const assignmentIds = await Assignment.find({ course: enrolment.course }).distinct('_id');
    if (assignmentIds.length > 0) {
      const hasSub = await Submission.exists({
        assignment: { $in: assignmentIds },
        student: enrolment.student,
      });
      if (hasSub) {
        return next(createHttpError(409, 'Remove dependent submissions before deleting this enrolment'));
      }
    }

    await Enrolment.deleteOne({ _id: enrolmentId });
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
}

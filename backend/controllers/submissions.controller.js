import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import multer from 'multer';
import Assignment from '../models/Assignment.js';
import Course from '../models/Course.js';
import Enrolment from '../models/Enrolment.js';
import Grade from '../models/Grade.js';
import Submission from '../models/Submission.js';
import User from '../models/User.js';
import { getUploadDir, MAX_UPLOAD_BYTES } from '../utils/constants.js';
import { createHttpError, getId, sendSuccess } from '../utils/http.js';
import { createSubmissionFieldsSchema, objectIdSchema } from '../utils/validation.js';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 },
});

export function uploadSubmissionMiddleware(req, res, next) {
  upload.single('file')(req, res, (err) => next(err));
}

function getSubmissionDiskPath(assignmentId, fileKey) {
  return path.join(getUploadDir(), 'submissions', String(assignmentId), String(fileKey));
}

function sanitizeFilename(rawName) {
  const name = path.win32.basename(rawName || '').trim();
  if (!name || name === '.' || name === '..' || name.length > 160 || /[\x00-\x1F\x7F]/.test(name)) {
    throw createHttpError(400, 'Invalid filename');
  }
  return name;
}

function formatSubmission(doc, gradeDoc = null) {
  const assignment = doc.assignment && typeof doc.assignment === 'object' ? doc.assignment : null;
  const student = doc.student && typeof doc.student === 'object' ? doc.student : null;
  return {
    id: getId(doc),
    assignmentId: getId(doc.assignment),
    assignmentTitle: assignment?.title || '',
    courseId: assignment?.course ? getId(assignment.course) : '',
    maxScore: assignment?.maxScore ?? null,
    studentId: getId(doc.student),
    studentName: student?.name || '',
    studentEmail: student?.email || '',
    fileName: doc.fileName,
    fileSize: doc.fileSize,
    mimeType: doc.mimeType,
    submittedAt: doc.submittedAt,
    grade: gradeDoc
      ? {
          id: getId(gradeDoc),
          score: gradeDoc.score,
          feedback: gradeDoc.feedback || '',
          gradedAt: gradeDoc.gradedAt,
        }
      : null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function listSubmissions(req, res, next) {
  try {
    const filter = {};

    if (req.params.assignmentId) {
      const assignmentId = objectIdSchema.parse(req.params.assignmentId);
      const assignment = await Assignment.findById(assignmentId).populate('course', 'faculty').lean();
      if (!assignment) return next(createHttpError(404, 'Assignment not found'));

      if (req.user.role === 'faculty' && getId(assignment.course?.faculty) !== req.user.id) {
        return next(createHttpError(403, 'You can only view submissions for your own courses'));
      }
      filter.assignment = assignment._id;
      if (req.user.role === 'student') filter.student = req.user.id;
    } else if (req.params.courseId) {
      const courseId = objectIdSchema.parse(req.params.courseId);
      const course = await Course.findById(courseId).select('_id faculty').lean();
      if (!course) return next(createHttpError(404, 'Course not found'));

      if (req.user.role === 'faculty' && getId(course.faculty) !== req.user.id) {
        return next(createHttpError(403, 'You can only view submissions for your own courses'));
      }
      const assignmentIds = await Assignment.find({ course: course._id }).distinct('_id');
      filter.assignment = { $in: assignmentIds };
      if (req.user.role === 'student') filter.student = req.user.id;
    } else if (req.user.role === 'student') {
      filter.student = req.user.id;
    } else if (req.user.role === 'faculty') {
      const courseIds = await Course.find({ faculty: req.user.id }).distinct('_id');
      const assignmentIds = await Assignment.find({ course: { $in: courseIds } }).distinct('_id');
      filter.assignment = { $in: assignmentIds };
    }

    const docs = await Submission.find(filter)
      .populate('assignment', 'title course maxScore dueAt')
      .populate('student', 'name email')
      .sort({ submittedAt: -1 })
      .lean();

    const subIds = docs.map((d) => d._id);
    const grades = subIds.length
      ? await Grade.find({ submission: { $in: subIds } }).lean()
      : [];
    const gradeBySub = new Map(grades.map((g) => [getId(g.submission), g]));

    return sendSuccess(
      res,
      200,
      docs.map((d) => formatSubmission(d, gradeBySub.get(getId(d)) || null)),
      'Submissions retrieved'
    );
  } catch (err) {
    return next(err);
  }
}

export async function getSubmissionById(req, res, next) {
  try {
    const submissionId = objectIdSchema.parse(req.params.submissionId);
    const doc = await Submission.findById(submissionId)
      .populate({ path: 'assignment', select: 'title course maxScore dueAt', populate: { path: 'course', select: 'faculty' } })
      .populate('student', 'name email')
      .lean();
    if (!doc) return next(createHttpError(404, 'Submission not found'));

    if (req.user.role === 'student' && getId(doc.student) !== req.user.id) {
      return next(createHttpError(403, 'You can only view your own submissions'));
    }
    if (req.user.role === 'faculty' && getId(doc.assignment?.course?.faculty) !== req.user.id) {
      return next(createHttpError(403, 'You can only view submissions for your own courses'));
    }

    const grade = await Grade.findOne({ submission: doc._id }).lean();
    return sendSuccess(res, 200, formatSubmission(doc, grade), 'Submission retrieved');
  } catch (err) {
    return next(err);
  }
}

/**
 * Accept a student upload only after validating identity, deadline and active enrolment.
 * A UUID becomes the disk file key; the original filename is display metadata.
 * The unique assignment/student index also rejects concurrent duplicate inserts.
 * Errors enter the catch handler, which attempts to remove the newly written file.
 */
export async function createSubmission(req, res, next) {
  let savedPath = null;
  try {
    if (!req.file || !req.file.size) {
      return next(createHttpError(400, 'A non-empty file is required (field name: "file")'));
    }
    const fileName = sanitizeFilename(req.file.originalname);
    const fields = createSubmissionFieldsSchema.parse(req.body);

    const assignment = await Assignment.findById(fields.assignmentId).lean();
    if (!assignment) return next(createHttpError(404, 'Assignment not found'));

    let studentId = fields.studentId;
    if (req.user.role === 'student') {
      if (studentId && studentId !== req.user.id) {
        return next(createHttpError(403, 'Students can only submit for themselves'));
      }
      studentId = req.user.id;
    } else if (!studentId) {
      return next(createHttpError(400, 'studentId is required when submitting as admin'));
    }

    const student = await User.findById(studentId).select('_id role').lean();
    if (!student || student.role !== 'student') {
      return next(createHttpError(400, 'studentId must reference a student account'));
    }

    if (new Date(assignment.dueAt).getTime() <= Date.now()) {
      return next(createHttpError(409, 'Assignment deadline has passed'));
    }

    const enrolled = await Enrolment.exists({
      course: assignment.course,
      student: student._id,
      status: 'active',
    });
    if (!enrolled) {
      return next(createHttpError(403, 'Active enrolment is required to submit'));
    }

    const existing = await Submission.exists({ assignment: assignment._id, student: student._id });
    if (existing) {
      return next(createHttpError(409, 'Submission already exists; replace it instead'));
    }

    const fileKey = randomUUID();
    savedPath = getSubmissionDiskPath(assignment._id, fileKey);
    await mkdir(path.dirname(savedPath), { recursive: true });
    await writeFile(savedPath, req.file.buffer, { flag: 'wx', mode: 0o600 });

    const created = await Submission.create({
      assignment: assignment._id,
      student: student._id,
      fileKey,
      fileName,
      fileSize: req.file.size,
      mimeType: req.file.mimetype || 'application/octet-stream',
      submittedAt: new Date(),
    });

    const populated = await Submission.findById(created._id)
      .populate('assignment', 'title course maxScore dueAt')
      .populate('student', 'name email')
      .lean();
    return sendSuccess(res, 201, formatSubmission(populated, null), 'Submission uploaded');
  } catch (err) {
    if (savedPath) await rm(savedPath, { force: true }).catch(() => {});
    if (err?.code === 11000) {
      err.publicMessage = 'Submission already exists for this assignment';
    }
    return next(err);
  }
}

/**
 * Reject uploads after the deadline and changes to graded submissions.
 * Write the replacement first, save its new metadata, then remove the old file.
 * On an error, the handler attempts to remove the new path.
 */
export async function replaceSubmission(req, res, next) {
  let newPath = null;
  try {
    const submissionId = objectIdSchema.parse(req.params.submissionId);
    if (!req.file || !req.file.size) {
      return next(createHttpError(400, 'A non-empty file is required (field name: "file")'));
    }
    const fileName = sanitizeFilename(req.file.originalname);

    const existing = await Submission.findById(submissionId);
    if (!existing) return next(createHttpError(404, 'Submission not found'));

    if (req.user.role === 'student' && getId(existing.student) !== req.user.id) {
      return next(createHttpError(403, 'You can only replace your own submissions'));
    }

    const graded = await Grade.exists({ submission: existing._id });
    if (graded) {
      return next(createHttpError(409, 'Graded submissions cannot be replaced'));
    }

    const assignment = await Assignment.findById(existing.assignment).lean();
    if (!assignment) return next(createHttpError(404, 'Assignment not found'));
    if (new Date(assignment.dueAt).getTime() <= Date.now()) {
      return next(createHttpError(409, 'Assignment deadline has passed'));
    }

    const oldFileKey = existing.fileKey;
    const newFileKey = randomUUID();
    newPath = getSubmissionDiskPath(assignment._id, newFileKey);
    await mkdir(path.dirname(newPath), { recursive: true });
    await writeFile(newPath, req.file.buffer, { flag: 'wx', mode: 0o600 });

    existing.fileKey = newFileKey;
    existing.fileName = fileName;
    existing.fileSize = req.file.size;
    existing.mimeType = req.file.mimetype || 'application/octet-stream';
    existing.submittedAt = new Date();
    await existing.save();

    await rm(getSubmissionDiskPath(assignment._id, oldFileKey), { force: true }).catch(() => {});

    const populated = await Submission.findById(existing._id)
      .populate('assignment', 'title course maxScore dueAt')
      .populate('student', 'name email')
      .lean();
    return sendSuccess(res, 200, formatSubmission(populated, null), 'Submission replaced');
  } catch (err) {
    if (newPath) await rm(newPath, { force: true }).catch(() => {});
    return next(err);
  }
}

/**
 * Check the requesting student or course faculty before reading the file.
 * Stream the file to the HTTP response instead of buffering the whole download.
 */
export async function downloadSubmissionFile(req, res, next) {
  try {
    const submissionId = objectIdSchema.parse(req.params.submissionId);
    const doc = await Submission.findById(submissionId)
      .populate({ path: 'assignment', select: 'course', populate: { path: 'course', select: 'faculty' } })
      .lean();
    if (!doc) return next(createHttpError(404, 'Submission not found'));

    if (req.user.role === 'student' && getId(doc.student) !== req.user.id) {
      return next(createHttpError(403, 'You can only download your own submissions'));
    }
    if (req.user.role === 'faculty' && getId(doc.assignment?.course?.faculty) !== req.user.id) {
      return next(createHttpError(403, 'You can only download submissions for your own courses'));
    }

    const diskPath = getSubmissionDiskPath(getId(doc.assignment), doc.fileKey);
    res.attachment(doc.fileName).type(doc.mimeType || 'application/octet-stream');
    await pipeline(createReadStream(diskPath), res);
    return undefined;
  } catch (err) {
    if (err?.code === 'ENOENT' && !res.headersSent) {
      return next(createHttpError(404, 'Submission file missing on disk'));
    }
    if (res.headersSent) return undefined;
    return next(err);
  }
}

export async function deleteSubmission(req, res, next) {
  try {
    const submissionId = objectIdSchema.parse(req.params.submissionId);
    const existing = await Submission.findById(submissionId).lean();
    if (!existing) return next(createHttpError(404, 'Submission not found'));

    if (req.user.role === 'student' && getId(existing.student) !== req.user.id) {
      return next(createHttpError(403, 'You can only delete your own submissions'));
    }

    const graded = await Grade.exists({ submission: existing._id });
    if (graded) {
      return next(createHttpError(409, 'Graded submissions cannot be deleted'));
    }

    await Submission.deleteOne({ _id: submissionId });
    await rm(getSubmissionDiskPath(existing.assignment, existing.fileKey), { force: true }).catch(() => {});
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
}

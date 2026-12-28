/**
 * Exports course gradebook data as a CSV stream.
 */

import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import Assignment from '../models/Assignment.js';
import Course from '../models/Course.js';
import Grade from '../models/Grade.js';
import Submission from '../models/Submission.js';
import User from '../models/User.js';
import { createHttpError, getId, isValidObjectId } from '../utils/http.js';

const CSV_HEADER = 'Student,Email,Assignment,Score,Maximum Score,Percentage,Feedback,Graded At\r\n';

function escapeCsvCell(value, { isText = false } = {}) {
  let str = value === null || value === undefined ? '' : String(value);
  if (isText && (/^\s*[=+\-@]/.test(str) || /^[\t\r\n]/.test(str))) {
    str = `'${str}`;
  }
  return `"${str.replaceAll('"', '""')}"`;
}

export async function exportCourseGradebook(req, res, next) {
  try {
    const courseId = req.params.courseId || req.params.id;
    if (!isValidObjectId(courseId)) {
      return next(createHttpError(400, 'Invalid course ID'));
    }

    const course = await Course.findById(courseId).select('_id title faculty').lean();
    if (!course) {
      return next(createHttpError(404, 'Course not found'));
    }

    if (req.user.role !== 'admin' && getId(course.faculty) !== req.user.id) {
      return next(createHttpError(403, 'Only the course faculty or an admin can export this gradebook'));
    }

    const safeTitle = course.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || courseId;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="gradebook-${safeTitle}.csv"`);

    const cursor = Grade.aggregate([
      {
        $lookup: {
          from: Submission.collection.name,
          localField: 'submission',
          foreignField: '_id',
          as: 'submissionDoc',
        },
      },
      { $unwind: '$submissionDoc' },
      {
        $lookup: {
          from: Assignment.collection.name,
          localField: 'submissionDoc.assignment',
          foreignField: '_id',
          as: 'assignmentDoc',
        },
      },
      { $unwind: '$assignmentDoc' },
      { $match: { 'assignmentDoc.course': course._id } },
      {
        $lookup: {
          from: User.collection.name,
          localField: 'submissionDoc.student',
          foreignField: '_id',
          as: 'studentDoc',
        },
      },
      { $unwind: '$studentDoc' },
      { $sort: { 'assignmentDoc.title': 1, 'studentDoc.name': 1, _id: 1 } },
      {
        $project: {
          _id: 0,
          studentName: '$studentDoc.name',
          studentEmail: '$studentDoc.email',
          assignmentTitle: '$assignmentDoc.title',
          score: 1,
          maxScore: '$assignmentDoc.maxScore',
          feedback: 1,
          gradedAt: 1,
        },
      },
    ]).cursor();

    let headerSent = false;
    const csvFormatter = new Transform({
      writableObjectMode: true,
      transform(row, _encoding, callback) {
        let prefix = '';
        if (!headerSent) {
          prefix = CSV_HEADER;
          headerSent = true;
        }
        const pct = row.maxScore > 0 ? ((row.score / row.maxScore) * 100).toFixed(1) + '%' : '0%';
        const gradedDate = row.gradedAt ? new Date(row.gradedAt).toISOString().slice(0, 10) : '';
        const line = [
          escapeCsvCell(row.studentName, { isText: true }),
          escapeCsvCell(row.studentEmail, { isText: true }),
          escapeCsvCell(row.assignmentTitle, { isText: true }),
          escapeCsvCell(row.score),
          escapeCsvCell(row.maxScore),
          escapeCsvCell(pct, { isText: true }),
          escapeCsvCell(row.feedback || '', { isText: true }),
          escapeCsvCell(gradedDate, { isText: true }),
        ].join(',');
        this.push(`${prefix}${line}\r\n`);
        callback();
      },
      flush(callback) {
        if (!headerSent) {
          this.push(CSV_HEADER);
          headerSent = true;
        }
        callback();
      },
    });

    await pipeline(cursor, csvFormatter, res);
    return undefined;
  } catch (err) {
    if (err?.code === 'ERR_STREAM_PREMATURE_CLOSE' || res.destroyed || res.headersSent) {
      return undefined;
    }
    return next(err);
  }
}

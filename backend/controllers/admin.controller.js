import { readFile } from 'node:fs/promises';
import path from 'node:path';
import Assignment from '../models/Assignment.js';
import Course from '../models/Course.js';
import Enrolment from '../models/Enrolment.js';
import Grade from '../models/Grade.js';
import Submission from '../models/Submission.js';
import User from '../models/User.js';
import { getLogDir, SAFE_USER_FIELDS } from '../utils/constants.js';
import { createHttpError, sendSuccess, toSafeUser } from '../utils/http.js';
import {
  logsQuerySchema,
  objectIdSchema,
  registerSchema,
  updateUserStatusSchema,
} from '../utils/validation.js';
import { createAccount } from './auth.controller.js';

export async function listUsers(_req, res, next) {
  try {
    const users = await User.find().select(SAFE_USER_FIELDS).sort({ createdAt: 1 }).lean();
    return sendSuccess(res, 200, users.map(toSafeUser), 'Users retrieved');
  } catch (err) {
    return next(err);
  }
}

export async function createFaculty(req, res, next) {
  try {
    const body = registerSchema.parse(req.body);
    const faculty = await createAccount(body, 'faculty');
    return sendSuccess(res, 201, faculty, 'Faculty account created');
  } catch (err) {
    return next(err);
  }
}

export async function updateUserStatus(req, res, next) {
  try {
    const userId = objectIdSchema.parse(req.params.userId);
    const body = updateUserStatusSchema.parse(req.body);

    if (userId === req.user.id && body.status === 'suspended') {
      return next(createHttpError(400, 'Admin cannot suspend their own account'));
    }

    const updated = await User.findByIdAndUpdate(
      userId,
      { status: body.status },
      { new: true, runValidators: true }
    )
      .select(SAFE_USER_FIELDS)
      .lean();

    if (!updated) {
      return next(createHttpError(404, 'User not found'));
    }
    return sendSuccess(res, 200, toSafeUser(updated), `User marked as ${updated.status}`);
  } catch (err) {
    return next(err);
  }
}

export async function getStats(_req, res, next) {
  try {
    const [
      totalUsers,
      activeUsers,
      suspendedUsers,
      students,
      faculty,
      admins,
      totalCourses,
      totalEnrolments,
      totalAssignments,
      totalSubmissions,
      totalGrades,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ status: 'active' }),
      User.countDocuments({ status: 'suspended' }),
      User.countDocuments({ role: 'student' }),
      User.countDocuments({ role: 'faculty' }),
      User.countDocuments({ role: 'admin' }),
      Course.countDocuments(),
      Enrolment.countDocuments({ status: 'active' }),
      Assignment.countDocuments(),
      Submission.countDocuments(),
      Grade.countDocuments(),
    ]);

    return sendSuccess(
      res,
      200,
      {
        totalUsers,
        activeUsers,
        suspendedUsers,
        students,
        faculty,
        admins,
        totalCourses,
        totalEnrolments,
        totalAssignments,
        totalSubmissions,
        totalGrades,
      },
      'Platform stats retrieved'
    );
  } catch (err) {
    return next(err);
  }
}

export async function getErrorLogs(req, res, next) {
  try {
    const query = logsQuerySchema.parse(req.query);
    const logFile = path.join(getLogDir(), 'error.log');
    let raw = '';
    try {
      raw = await readFile(logFile, 'utf8');
    } catch (err) {
      if (err?.code === 'ENOENT') {
        return sendSuccess(res, 200, { entries: [], total: 0 }, 'No error logs recorded');
      }
      throw err;
    }

    const lines = raw
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const entries = lines
      .slice(-query.limit)
      .reverse()
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return { raw: line };
        }
      });

    return sendSuccess(res, 200, { entries, total: lines.length }, 'Error logs retrieved');
  } catch (err) {
    return next(err);
  }
}
//

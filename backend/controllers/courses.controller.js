import mongoose from 'mongoose';
import Assignment from '../models/Assignment.js';
import Course from '../models/Course.js';
import Enrolment from '../models/Enrolment.js';
import User from '../models/User.js';
import { createHttpError, escapeRegex, getId, sendSuccess } from '../utils/http.js';
import {
  courseQuerySchema,
  createCourseSchema,
  objectIdSchema,
  updateCourseSchema,
} from '../utils/validation.js';

function formatCourseDoc(doc, enrolmentCount = 0) {
  const facultyObj = doc.faculty && typeof doc.faculty === 'object' ? doc.faculty : null;
  const count = Number(enrolmentCount) || 0;
  return {
    id: getId(doc),
    title: doc.title,
    department: doc.department,
    description: doc.description || '',
    credits: doc.credits,
    capacity: doc.capacity,
    startDate: doc.startDate,
    faculty: facultyObj
      ? { id: getId(facultyObj), name: facultyObj.name, email: facultyObj.email }
      : { id: getId(doc.faculty) },
    facultyId: getId(doc.faculty),
    facultyName: facultyObj?.name || '',
    enrolmentCount: count,
    seatsLeft: Math.max(0, doc.capacity - count),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

// GET /api/courses — JOIN 1: courses + faculty + active enrolment counts with search/filter/sort/pagination
export async function listCourses(req, res, next) {
  try {
    const query = courseQuerySchema.parse(req.query);
    const match = {};

    if (query.search) {
      // Escape user-supplied regex metacharacters before building a case-insensitive matcher
      const rx = new RegExp(escapeRegex(query.search), 'i');
      match.$or = [{ title: rx }, { facultyName: rx }];
    }
    if (query.department) {
      match.department = new RegExp(`^${escapeRegex(query.department)}$`, 'i');
    }
    if (query.credits !== undefined) {
      match.credits = query.credits;
    }
    if (query.seatsLeft !== undefined) {
      match.seatsLeft = { $gte: query.seatsLeft };
    }

    const sortField = query.sort === 'enrolmentCount' ? 'enrolmentCount' : 'startDate';
    const dir = query.order === 'desc' ? -1 : 1;

    // Single aggregation pipeline: join faculty + active enrolments, compute seatsLeft, filter, and paginate
    const [result] = await Course.aggregate([
      // Join the owning faculty document from the users collection
      {
        $lookup: {
          from: User.collection.name,
          localField: 'faculty',
          foreignField: '_id',
          as: 'facultyDoc',
        },
      },
      { $unwind: '$facultyDoc' },
      // Count only active enrolments per course using a correlated subquery
      {
        $lookup: {
          from: Enrolment.collection.name,
          let: { cid: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    { $eq: ['$course', '$$cid'] },
                    { $eq: ['$status', 'active'] },
                  ],
                },
              },
            },
            { $count: 'n' },
          ],
          as: 'activeEnrolments',
        },
      },
      // Derive API-friendly IDs, faculty display fields, and live seat availability
      {
        $addFields: {
          id: { $toString: '$_id' },
          facultyId: { $toString: '$facultyDoc._id' },
          facultyName: '$facultyDoc.name',
          facultyEmail: '$facultyDoc.email',
          enrolmentCount: { $ifNull: [{ $arrayElemAt: ['$activeEnrolments.n', 0] }, 0] },
          seatsLeft: {
            $subtract: [
              '$capacity',
              { $ifNull: [{ $arrayElemAt: ['$activeEnrolments.n', 0] }, 0] },
            ],
          },
        },
      },
      // Apply search/department/credits/seatsLeft filters after computed fields exist
      ...(Object.keys(match).length ? [{ $match: match }] : []),
      {
        $project: {
          _id: 0,
          id: 1,
          title: 1,
          department: 1,
          description: 1,
          credits: 1,
          capacity: 1,
          startDate: 1,
          facultyId: 1,
          facultyName: 1,
          facultyEmail: 1,
          enrolmentCount: 1,
          seatsLeft: 1,
          createdAt: 1,
          updatedAt: 1,
        },
      },
      // $facet computes total matching count and the requested page slice in one round-trip
      {
        $facet: {
          meta: [{ $count: 'total' }],
          items: [
            { $sort: { [sortField]: dir, id: 1 } },
            { $skip: (query.page - 1) * query.limit },
            { $limit: query.limit },
          ],
        },
      },
    ]);

    const items = result?.items || [];
    const total = result?.meta?.[0]?.total || 0;
    return sendSuccess(res, 200, items, 'Courses retrieved', {
      page: query.page,
      limit: query.limit,
      total,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getCourseById(req, res, next) {
  try {
    const courseId = objectIdSchema.parse(req.params.courseId);
    const course = await Course.findById(courseId).populate('faculty', 'name email').lean();
    if (!course) {
      return next(createHttpError(404, 'Course not found'));
    }
    const activeCount = await Enrolment.countDocuments({ course: course._id, status: 'active' });
    return sendSuccess(res, 200, formatCourseDoc(course, activeCount), 'Course retrieved');
  } catch (err) {
    return next(err);
  }
}

export async function createCourse(req, res, next) {
  try {
    const body = createCourseSchema.parse(req.body);
    let facultyId = body.facultyId;

    if (req.user.role === 'faculty') {
      if (facultyId && facultyId !== req.user.id) {
        return next(createHttpError(403, 'Faculty can only create courses for themselves'));
      }
      facultyId = req.user.id;
    } else if (!facultyId) {
      return next(createHttpError(400, 'facultyId is required when creating a course as admin'));
    }

    const faculty = await User.findById(facultyId).select('_id role name email').lean();
    if (!faculty) {
      return next(createHttpError(404, 'Faculty account not found'));
    }
    if (faculty.role !== 'faculty') {
      return next(createHttpError(400, 'facultyId must reference a faculty account'));
    }

    const course = await Course.create({
      title: body.title,
      department: body.department,
      description: body.description,
      credits: body.credits,
      capacity: body.capacity,
      startDate: body.startDate,
      faculty: faculty._id,
    });

    const populated = await Course.findById(course._id).populate('faculty', 'name email').lean();
    return sendSuccess(res, 201, formatCourseDoc(populated, 0), 'Course created');
  } catch (err) {
    return next(err);
  }
}

export async function updateCourse(req, res, next) {
  try {
    const courseId = objectIdSchema.parse(req.params.courseId);
    const body = updateCourseSchema.parse(req.body);

    const course = await Course.findById(courseId);
    if (!course) {
      return next(createHttpError(404, 'Course not found'));
    }
    if (req.user.role !== 'admin' && getId(course.faculty) !== req.user.id) {
      return next(createHttpError(403, 'You can only update your own courses'));
    }

    const activeCount = await Enrolment.countDocuments({ course: course._id, status: 'active' });
    if (body.capacity !== undefined && body.capacity < activeCount) {
      return next(
        createHttpError(409, `Capacity cannot be lower than active enrolments (${activeCount})`)
      );
    }

    Object.assign(course, body);
    await course.save();

    const populated = await Course.findById(course._id).populate('faculty', 'name email').lean();
    return sendSuccess(res, 200, formatCourseDoc(populated, activeCount), 'Course updated');
  } catch (err) {
    return next(err);
  }
}

export async function deleteCourse(req, res, next) {
  try {
    const courseId = objectIdSchema.parse(req.params.courseId);
    const course = await Course.findById(courseId).lean();
    if (!course) {
      return next(createHttpError(404, 'Course not found'));
    }
    if (req.user.role !== 'admin' && getId(course.faculty) !== req.user.id) {
      return next(createHttpError(403, 'You can only delete your own courses'));
    }

    const [enrolmentExists, assignmentExists] = await Promise.all([
      Enrolment.exists({ course: new mongoose.Types.ObjectId(courseId) }),
      Assignment.exists({ course: new mongoose.Types.ObjectId(courseId) }),
    ]);
    if (enrolmentExists) {
      return next(createHttpError(409, 'Remove dependent enrolments before deleting this course'));
    }
    if (assignmentExists) {
      return next(createHttpError(409, 'Remove dependent assignments before deleting this course'));
    }

    await Course.deleteOne({ _id: courseId });
    return res.status(204).end();
  } catch (err) {
    return next(err);
  }
}

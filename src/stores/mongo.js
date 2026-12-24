'use strict';

const mongoose = require('mongoose');
const { fields, keys, conflict, mutations } = require('./common');
const { registerModels } = require('../models');

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function toPlain(resource, doc) {
  if (!doc) return null;
  const plain = { id: doc._id };
  for (const field of fields[resource]) {
    if (field !== 'id' && Object.hasOwn(doc, field)) plain[field] = doc[field];
  }
  return plain;
}

function toFilter(resource, filters = {}) {
  const columns = keys(resource, filters);
  const query = {};
  for (const column of columns) {
    if (column === 'id') query._id = filters[column];
    else if (resource === 'users' && column === 'email') query.email = String(filters[column]).toLowerCase();
    else query[column] = filters[column];
  }
  return query;
}

function transactions(models) {
  const get = async (r, id) => toPlain(r, await models[r].findById(id).lean());
  return {
    get,
    count(r, filters) {
      return models[r].countDocuments(toFilter(r, filters));
    },
    async hasScoreAbove(assignmentId, maxScore) {
      const submissionIds = await models.submissions.find({ assignmentId }).distinct('_id');
      if (!submissionIds.length) return false;
      return Boolean(await models.grades.exists({ submissionId: { $in: submissionIds }, score: { $gt: maxScore } }));
    },
    async insert(r, row) {
      const { id, ...rest } = row;
      await models[r].create({ _id: id, ...rest });
      return get(r, id);
    },
    async change(r, id, patch) {
      await models[r].findByIdAndUpdate(id, { $set: patch }, { new: true, runValidators: true });
      return get(r, id);
    },
    async delete(r, id) {
      await models[r].deleteOne({ _id: id });
    }
  };
}

async function listCourses(models, query) {
  const docs = await models.courses.find(query).sort({ _id: 1 }).populate('facultyId', 'name').lean();
  if (!docs.length) return [];
  const counts = await models.enrolments.aggregate([
    { $match: { courseId: { $in: docs.map(d => d._id) }, status: 'active' } },
    { $group: { _id: '$courseId', n: { $sum: 1 } } }
  ]);
  const countMap = new Map(counts.map(c => [c._id, c.n]));
  return docs.map(doc => {
    const faculty = doc.facultyId && typeof doc.facultyId === 'object' ? doc.facultyId : { _id: doc.facultyId, name: null };
    const enrolmentCount = countMap.get(doc._id) || 0;
    return {
      ...toPlain('courses', doc),
      facultyId: faculty._id,
      facultyName: faculty.name,
      enrolmentCount,
      seatsLeft: doc.capacity - enrolmentCount
    };
  });
}

async function listEnrolments(models, query) {
  const docs = await models.enrolments.find(query).sort({ _id: 1 })
    .populate('courseId', 'title')
    .populate('studentId', 'name')
    .lean();
  return docs.map(doc => {
    const course = doc.courseId && typeof doc.courseId === 'object' ? doc.courseId : { _id: doc.courseId, title: null };
    const student = doc.studentId && typeof doc.studentId === 'object' ? doc.studentId : { _id: doc.studentId, name: null };
    return {
      ...toPlain('enrolments', doc),
      courseId: course._id,
      courseTitle: course.title,
      studentId: student._id,
      studentName: student.name
    };
  });
}

async function queryCourses(models, options = {}) {
  const { search, department, credits, seatsLeft, sort = 'startDate', order = 'asc', page = 1, limit = 20 } = options;
  const usersCol = models.users.collection.name;
  const enrolmentsCol = models.enrolments.collection.name;
  const match = {};
  if (search) {
    const rx = new RegExp(escapeRegex(search), 'i');
    match.$or = [{ title: rx }, { facultyName: rx }];
  }
  if (department) match.department = new RegExp('^' + escapeRegex(department) + '$', 'i');
  if (credits !== undefined) match.credits = credits;
  if (seatsLeft !== undefined) match.seatsLeft = { $gte: seatsLeft };

  const sortField = sort === 'enrolmentCount' ? 'enrolmentCount' : 'startDate';
  const dir = order === 'desc' ? -1 : 1;

  const [result] = await models.courses.aggregate([
    { $lookup: { from: usersCol, localField: 'facultyId', foreignField: '_id', as: 'faculty' } },
    { $unwind: '$faculty' },
    {
      $lookup: {
        from: enrolmentsCol,
        let: { cid: '$_id' },
        pipeline: [
          { $match: { $expr: { $and: [{ $eq: ['$courseId', '$$cid'] }, { $eq: ['$status', 'active'] }] } } },
          { $count: 'n' }
        ],
        as: 'activeEnrolments'
      }
    },
    {
      $addFields: {
        id: '$_id',
        facultyName: '$faculty.name',
        enrolmentCount: { $ifNull: [{ $arrayElemAt: ['$activeEnrolments.n', 0] }, 0] },
        seatsLeft: { $subtract: ['$capacity', { $ifNull: [{ $arrayElemAt: ['$activeEnrolments.n', 0] }, 0] }] }
      }
    },
    ...(Object.keys(match).length ? [{ $match: match }] : []),
    { $project: { _id: 0, faculty: 0, activeEnrolments: 0 } },
    {
      $facet: {
        meta: [{ $count: 'total' }],
        items: [{ $sort: { [sortField]: dir, id: 1 } }, { $skip: (page - 1) * limit }, { $limit: limit }]
      }
    }
  ]);

  const total = result?.meta[0]?.total || 0;
  return { items: result?.items || [], total, page, limit };
}

async function openMongo(mongoUri, mongoDb = 'lg4_course_portal') {
  if (!mongoUri) throw new Error('MONGODB_URI is required');
  const connection = await mongoose.createConnection(mongoUri, {
    dbName: mongoDb,
    family: 4,
    autoSelectFamily: false,
    serverSelectionTimeoutMS: 30000,
    socketTimeoutMS: 45000
  }).asPromise();
  const models = registerModels(connection);
  await Promise.all(Object.values(models).map(model => model.init()));
  const tx = transactions(models);

  let queue = Promise.resolve();
  function serial(work) {
    const result = queue.then(work);
    queue = result.catch(() => {});
    return result;
  }

  function transaction(fn) {
    return serial(async () => {
      try {
        return await fn(tx);
      } catch (error) {
        if (error?.code === 11000) throw conflict('Record conflicts with a database constraint');
        if (error?.name === 'ValidationError') throw Object.assign(new Error(error.message), { status: 400 });
        throw error;
      }
    });
  }

  async function list(r, filters = {}) {
    const query = toFilter(r, filters);
    if (r === 'courses') return listCourses(models, query);
    if (r === 'enrolments') return listEnrolments(models, query);
    const docs = await models[r].find(query).sort({ _id: 1 }).lean();
    return docs.map(doc => toPlain(r, doc));
  }

  return {
    ...mutations(transaction),
    get: async (r, id) => (await serial(() => list(r, { id })))[0] || null,
    list: (r, filters) => serial(() => list(r, filters)),
    findUserByEmail: async email => (await serial(() => list('users', { email })))[0] || null,
    queryCourses: (options = {}) => serial(() => queryCourses(models, options)),
    async *gradeRows(courseId) {
      const subCol = models.submissions.collection.name;
      const assignCol = models.assignments.collection.name;
      const usersCol = models.users.collection.name;
      const cursor = models.grades.aggregate([
        { $lookup: { from: subCol, localField: 'submissionId', foreignField: '_id', as: 'submission' } },
        { $unwind: '$submission' },
        { $lookup: { from: assignCol, localField: 'submission.assignmentId', foreignField: '_id', as: 'assignment' } },
        { $unwind: '$assignment' },
        { $match: { 'assignment.courseId': courseId } },
        { $lookup: { from: usersCol, localField: 'submission.studentId', foreignField: '_id', as: 'student' } },
        { $unwind: '$student' },
        { $sort: { 'assignment.title': 1, 'student.name': 1, _id: 1 } },
        {
          $project: {
            _id: 0,
            studentName: '$student.name',
            assignmentTitle: '$assignment.title',
            score: 1,
            maxScore: '$assignment.maxScore'
          }
        }
      ]).cursor();
      for await (const row of cursor) yield row;
    },
    close: () => serial(() => connection.close())
  };
}

module.exports = { openMongo };

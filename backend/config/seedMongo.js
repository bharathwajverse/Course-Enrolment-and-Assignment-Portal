import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import Assignment from '../models/Assignment.js';
import Course from '../models/Course.js';
import Enrolment from '../models/Enrolment.js';
import Grade from '../models/Grade.js';
import Submission from '../models/Submission.js';
import User from '../models/User.js';
import { getUploadDir } from '../utils/constants.js';
import { closeDb, connectDb } from './db.js';

const BCRYPT_ROUNDS = 10;

// Demo/dev seed accounts for LG-4 Course Enrolment and Assignment Portal
const SEED_USERS = [
  { name: 'Campus Office Admin', email: 'admin@lg4portal.dev', password: 'DevAdmin!Login1', role: 'admin' },
  { name: 'Dr. Anita Rao', email: 'faculty@example.org', password: 'DevFaculty!Login1', role: 'faculty' },
  { name: 'Mr. Yugandhar Gurjalwar', email: 'yugandhar@lg4portal.dev', password: 'DevFaculty!Login2', role: 'faculty' },
  { name: 'Srijani Yerram', email: 'srijani@lg4portal.dev', password: 'DevStudent!Login1', role: 'student' },
  { name: 'Srimurthi Ashish', email: 'ashish@lg4portal.dev', password: 'DevStudent!Login2', role: 'student' },
  { name: 'Sure Abhiram', email: 'abhiram@lg4portal.dev', password: 'DevStudent!Login3', role: 'student' },
  { name: 'Syed Israr Hussain', email: 'israr@lg4portal.dev', password: 'DevStudent!Login4', role: 'student' },
  { name: 'Syalada Sai Manikanta Bharadwaj', email: 'bharadwaj@lg4portal.dev', password: 'DevStudent!Login5', role: 'student' },
];

async function cleanLegacyStringIds() {
  // Remove any legacy UUID-keyed documents from the pre-refactor schema
  const collections = ['users', 'courses', 'enrolments', 'assignments', 'submissions', 'grades'];
  for (const name of collections) {
    const col = mongoose.connection.db.collection(name);
    const deleted = await col.deleteMany({ _id: { $type: 'string' } });
    if (deleted.deletedCount > 0) {
      console.log(`Cleaned ${deleted.deletedCount} legacy string-_id doc(s) from ${name}`);
    }
  }
}

async function seedMongo() {
  await connectDb();
  await cleanLegacyStringIds();
  await Promise.all([
    User.syncIndexes(),
    Course.syncIndexes(),
    Enrolment.syncIndexes(),
    Assignment.syncIndexes(),
    Submission.syncIndexes(),
    Grade.syncIndexes(),
  ]);

  const userMap = new Map();
  for (const def of SEED_USERS) {
    let user = await User.findOne({ email: def.email });
    if (!user) {
      const passwordHash = await bcrypt.hash(def.password, BCRYPT_ROUNDS);
      user = await User.create({
        name: def.name,
        email: def.email,
        passwordHash,
        role: def.role,
        status: 'active',
      });
    }
    userMap.set(def.email, user);
  }

  const courseDefs = [
    {
      title: 'Backend Development Fundamentals',
      facultyEmail: 'yugandhar@lg4portal.dev',
      department: 'Computer Science',
      description: 'Express 5 REST APIs, MongoDB Atlas, Mongoose, JWT authentication, RBAC, and streaming CSV pipelines.',
      credits: 4,
      capacity: 6,
      startDate: new Date('2026-11-02T00:00:00.000Z'),
    },
    {
      title: 'Database Systems & Aggregation',
      facultyEmail: 'faculty@example.org',
      department: 'Computer Science',
      description: 'Relational design, indexing, transactions, and MongoDB aggregation pipelines with $lookup and $facet.',
      credits: 4,
      capacity: 5,
      startDate: new Date('2026-11-10T00:00:00.000Z'),
    },
    {
      title: 'Applied Data Engineering',
      facultyEmail: 'faculty@example.org',
      department: 'Data Science',
      description: 'Backpressure-safe Node.js streams, ETL validation, CSV sanitization, and analytical data modeling.',
      credits: 3,
      capacity: 4,
      startDate: new Date('2026-12-01T00:00:00.000Z'),
    },
    {
      title: 'Distributed Cloud Architecture',
      facultyEmail: 'yugandhar@lg4portal.dev',
      department: 'Electronics',
      description: 'Scalable microservices, observability, rate limiting, security headers, and replica-set transactions.',
      credits: 3,
      capacity: 3,
      startDate: new Date('2027-01-05T00:00:00.000Z'),
    },
  ];

  const courseMap = new Map();
  for (const def of courseDefs) {
    const faculty = userMap.get(def.facultyEmail);
    let course = await Course.findOne({ title: def.title, faculty: faculty._id });
    if (!course) {
      course = await Course.create({
        title: def.title,
        faculty: faculty._id,
        department: def.department,
        description: def.description,
        credits: def.credits,
        capacity: def.capacity,
        startDate: def.startDate,
      });
    }
    courseMap.set(def.title, course);
  }

  const enrolmentDefs = [
    { course: 'Backend Development Fundamentals', student: 'srijani@lg4portal.dev', status: 'active' },
    { course: 'Backend Development Fundamentals', student: 'ashish@lg4portal.dev', status: 'active' },
    { course: 'Backend Development Fundamentals', student: 'abhiram@lg4portal.dev', status: 'active' },
    { course: 'Backend Development Fundamentals', student: 'israr@lg4portal.dev', status: 'active' },
    { course: 'Backend Development Fundamentals', student: 'bharadwaj@lg4portal.dev', status: 'active' },
    { course: 'Database Systems & Aggregation', student: 'srijani@lg4portal.dev', status: 'active' },
    { course: 'Database Systems & Aggregation', student: 'ashish@lg4portal.dev', status: 'active' },
    { course: 'Database Systems & Aggregation', student: 'bharadwaj@lg4portal.dev', status: 'active' },
    { course: 'Applied Data Engineering', student: 'abhiram@lg4portal.dev', status: 'active' },
    { course: 'Applied Data Engineering', student: 'israr@lg4portal.dev', status: 'active' },
    { course: 'Distributed Cloud Architecture', student: 'bharadwaj@lg4portal.dev', status: 'active' },
  ];

  for (const def of enrolmentDefs) {
    const course = courseMap.get(def.course);
    const student = userMap.get(def.student);
    await Enrolment.updateOne(
      { course: course._id, student: student._id },
      { $setOnInsert: { status: def.status, enrolledAt: new Date() } },
      { upsert: true }
    );
  }

  const future30 = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
  const future60 = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000);
  const past5 = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000);

  const assignmentDefs = [
    {
      course: 'Backend Development Fundamentals',
      title: 'REST API Design & CRUD Lab',
      description: 'Design modular Express 5 routes, controllers, and Zod validation schemas.',
      dueAt: future30,
      maxScore: 100,
    },
    {
      course: 'Backend Development Fundamentals',
      title: 'JWT Auth & RBAC Milestone',
      description: 'Implement bcrypt password hashing, JWT login, and 3-role RBAC guards.',
      dueAt: future60,
      maxScore: 100,
    },
    {
      course: 'Database Systems & Aggregation',
      title: 'MongoDB $lookup Pipeline Report',
      description: 'Submit an aggregation query returning course enrolment counts and seats left.',
      dueAt: future30,
      maxScore: 50,
    },
    {
      course: 'Database Systems & Aggregation',
      title: 'Schema Indexing Exercise (Closed)',
      description: 'Closed assignment demonstrating deadline enforcement.',
      dueAt: past5,
      maxScore: 50,
    },
    {
      course: 'Applied Data Engineering',
      title: 'Streaming CSV Gradebook Pipeline',
      description: 'Build a Transform stream with formula-injection protection and backpressure.',
      dueAt: future30,
      maxScore: 100,
    },
  ];

  const assignmentMap = new Map();
  for (const def of assignmentDefs) {
    const course = courseMap.get(def.course);
    let assignment = await Assignment.findOne({ course: course._id, title: def.title });
    if (!assignment) {
      assignment = await Assignment.create({
        course: course._id,
        title: def.title,
        description: def.description,
        dueAt: def.dueAt,
        maxScore: def.maxScore,
      });
    }
    assignmentMap.set(def.title, assignment);
  }

  const submissionDefs = [
    {
      assignment: 'REST API Design & CRUD Lab',
      student: 'srijani@lg4portal.dev',
      fileName: 'srijani-courses-api.txt',
      content: 'LG-4 Submission: Modular Express 5 course CRUD routes and Zod validation.\n',
      score: 94,
      feedback: 'Clean controller separation and thorough validation.',
      grader: 'yugandhar@lg4portal.dev',
    },
    {
      assignment: 'REST API Design & CRUD Lab',
      student: 'ashish@lg4portal.dev',
      fileName: 'ashish-enrolments-api.txt',
      content: 'LG-4 Submission: Atomic enrolment capacity check with MongoDB transactions.\n',
      score: 92,
      feedback: 'Great handling of duplicate enrolments and capacity limits.',
      grader: 'yugandhar@lg4portal.dev',
    },
    {
      assignment: 'REST API Design & CRUD Lab',
      student: 'bharadwaj@lg4portal.dev',
      fileName: 'bharadwaj-grades-stream.txt',
      content: 'LG-4 Submission: Streaming CSV gradebook export with formula escaping.\n',
      score: 96,
      feedback: 'Excellent backpressure handling and CSV sanitization.',
      grader: 'yugandhar@lg4portal.dev',
    },
    {
      assignment: 'MongoDB $lookup Pipeline Report',
      student: 'bharadwaj@lg4portal.dev',
      fileName: 'bharadwaj-aggregation-lab.txt',
      content: 'Aggregation pipeline with $lookup, $addFields, $match, and $facet pagination.\n',
      score: 48,
      feedback: 'Well-indexed pipeline and accurate seat computation.',
      grader: 'faculty@example.org',
    },
    {
      assignment: 'REST API Design & CRUD Lab',
      student: 'abhiram@lg4portal.dev',
      fileName: 'abhiram-assignments-api.txt',
      content: 'LG-4 Submission: Assignment CRUD with maxScore regression protection.\n',
      score: null,
      feedback: '',
      grader: null,
    },
  ];

  for (const def of submissionDefs) {
    const assignment = assignmentMap.get(def.assignment);
    const student = userMap.get(def.student);
    let sub = await Submission.findOne({ assignment: assignment._id, student: student._id });
    if (!sub) {
      const fileKey = randomUUID();
      const buf = Buffer.from(def.content, 'utf8');
      const diskPath = path.join(getUploadDir(), 'submissions', String(assignment._id), fileKey);
      await mkdir(path.dirname(diskPath), { recursive: true });
      await writeFile(diskPath, buf, { mode: 0o600 });

      sub = await Submission.create({
        assignment: assignment._id,
        student: student._id,
        fileKey,
        fileName: def.fileName,
        fileSize: buf.length,
        mimeType: 'text/plain',
        submittedAt: new Date(),
      });
    }

    if (def.score !== null) {
      const grader = userMap.get(def.grader);
      await Grade.updateOne(
        { submission: sub._id },
        {
          $setOnInsert: {
            score: def.score,
            feedback: def.feedback,
            gradedBy: grader._id,
            gradedAt: new Date(),
          },
        },
        { upsert: true }
      );
    }
  }

  const counts = await Promise.all([
    User.countDocuments(),
    Course.countDocuments(),
    Enrolment.countDocuments(),
    Assignment.countDocuments(),
    Submission.countDocuments(),
    Grade.countDocuments(),
  ]);

  console.log(
    'MongoDB Atlas seed complete:',
    JSON.stringify({
      users: counts[0],
      courses: counts[1],
      enrolments: counts[2],
      assignments: counts[3],
      submissions: counts[4],
      grades: counts[5],
    })
  );
}

try {
  await seedMongo();
} catch (err) {
  console.error('MongoDB seed failed:', err.message);
  process.exitCode = 1;
} finally {
  await closeDb();
}

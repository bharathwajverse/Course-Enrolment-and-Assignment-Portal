const { z } = require('zod');

const id = z.string().uuid();
const name = z.string().trim().min(1).max(120);
const email = z.string().trim().email().max(254).toLowerCase();
const password = z.string().min(8).refine(value => Buffer.byteLength(value) <= 72, 'Use at most 72 UTF-8 bytes');
const registerSchema = z.object({ name, email, password }).strict();
const loginSchema = z.object({ email, password }).strict();
const roles = ['admin', 'faculty', 'student'];
const timestamp = z.string().datetime({ offset: true }).transform(value => new Date(value).toISOString());
const calendarDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value => {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(value);
}).transform(value => new Date(value).toISOString());
const course = z.object({
  title: name, department: name, credits: z.number().int().min(1).max(40),
  capacity: z.number().int().min(1).max(100000), startDate: z.union([timestamp, calendarDate]),
  facultyId: id.optional()
}).strict();
const enrolment = z.object({
  courseId: id, studentId: id.optional(), status: z.enum(['active', 'withdrawn']).default('active')
}).strict();
const assignment = z.object({
  courseId: id, title: name, dueAt: timestamp, maxScore: z.number().positive().max(10000)
}).strict();
const grade = z.object({
  submissionId: id, score: z.number().nonnegative().max(10000), feedback: z.string().trim().max(2000).default('')
}).strict();

const creates = { courses: course, enrolments: enrolment, assignments: assignment, grades: grade };
const mutable = {
  courses: course.omit({ facultyId: true }), enrolments: enrolment.pick({ status: true }),
  assignments: assignment.omit({ courseId: true }), grades: grade.omit({ submissionId: true })
};
const patches = Object.fromEntries(Object.entries(mutable).map(([key, schema]) =>
  [key, schema.partial().refine(value => Object.keys(value).length > 0, 'Supply a field to update')]));
const queryNumber = (min, max) => z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(min).max(max));
const courseQuery = z.object({
  search: name.optional(), department: name.optional(), credits: queryNumber(1,40).optional(),
  seatsLeft: queryNumber(0,100000).optional(), sort: z.enum(['startDate','enrolmentCount']).default('startDate'),
  order: z.enum(['asc','desc']).default('asc'), page: queryNumber(1,100000).default(1),
  limit: queryNumber(1,100).default(20)
}).strict();
const uploadFields = z.object({ assignmentId: id, studentId: id.optional() }).strict();
const empty = z.object({}).strict();

module.exports = { id, roles, registerSchema, loginSchema, creates, patches, courseQuery, uploadFields, empty };

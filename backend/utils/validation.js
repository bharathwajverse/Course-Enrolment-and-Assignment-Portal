import { z } from 'zod';
import { ENROLMENT_STATUSES, USER_STATUSES } from './constants.js';
import { isValidObjectId } from './http.js';

export const objectIdSchema = z
  .string()
  .trim()
  .refine(isValidObjectId, 'Invalid record ID');

const nameSchema = z.string().trim().min(2, 'Must be at least 2 characters').max(120);
const emailSchema = z
  .string()
  .trim()
  .email('Valid email is required')
  .max(254)
  .transform((v) => v.toLowerCase());
const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .refine((v) => Buffer.byteLength(v) <= 72, 'Password must be at most 72 UTF-8 bytes');

const isoDateTimeSchema = z
  .string()
  .trim()
  .refine((v) => !Number.isNaN(Date.parse(v)), 'Must be a valid date/time')
  .transform((v) => new Date(v));

const positiveQueryInt = (min, max) =>
  z
    .string()
    .regex(/^\d+$/, 'Must be a non-negative integer')
    .transform(Number)
    .pipe(z.number().int().min(min).max(max));

export const registerSchema = z
  .object({
    name: nameSchema,
    email: emailSchema,
    password: passwordSchema,
  })
  .strict();

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z.string().min(1, 'Password is required'),
  })
  .strict();

export const updateUserStatusSchema = z
  .object({
    status: z.enum(USER_STATUSES),
  })
  .strict();

export const logsQuerySchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(200).default(50),
  })
  .strict();

export const createCourseSchema = z
  .object({
    title: nameSchema,
    department: nameSchema,
    description: z.string().trim().max(1000).default(''),
    credits: z.coerce.number().int().min(1).max(40),
    capacity: z.coerce.number().int().min(1).max(100000),
    startDate: isoDateTimeSchema,
    facultyId: objectIdSchema.optional(),
  })
  .strict();

export const updateCourseSchema = z
  .object({
    title: nameSchema.optional(),
    department: nameSchema.optional(),
    description: z.string().trim().max(1000).optional(),
    credits: z.coerce.number().int().min(1).max(40).optional(),
    capacity: z.coerce.number().int().min(1).max(100000).optional(),
    startDate: isoDateTimeSchema.optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Supply at least one field to update');

export const courseQuerySchema = z
  .object({
    search: z.string().trim().max(120).optional(),
    department: z.string().trim().max(120).optional(),
    credits: positiveQueryInt(1, 40).optional(),
    seatsLeft: positiveQueryInt(0, 100000).optional(),
    sort: z.enum(['startDate', 'enrolmentCount']).default('startDate'),
    order: z.enum(['asc', 'desc']).default('asc'),
    page: positiveQueryInt(1, 100000).default(1),
    limit: positiveQueryInt(1, 100).default(20),
  })
  .strict();

export const createEnrolmentSchema = z
  .object({
    courseId: objectIdSchema,
    studentId: objectIdSchema.optional(),
    status: z.enum(ENROLMENT_STATUSES).default('active'),
  })
  .strict();

export const updateEnrolmentSchema = z
  .object({
    status: z.enum(ENROLMENT_STATUSES),
  })
  .strict();

export const createAssignmentSchema = z
  .object({
    courseId: objectIdSchema,
    title: nameSchema,
    description: z.string().trim().max(1000).default(''),
    dueAt: isoDateTimeSchema,
    maxScore: z.coerce.number().positive('maxScore must be greater than 0').max(10000),
  })
  .strict();

export const updateAssignmentSchema = z
  .object({
    title: nameSchema.optional(),
    description: z.string().trim().max(1000).optional(),
    dueAt: isoDateTimeSchema.optional(),
    maxScore: z.coerce.number().positive('maxScore must be greater than 0').max(10000).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Supply at least one field to update');

export const createSubmissionFieldsSchema = z
  .object({
    assignmentId: objectIdSchema,
    studentId: objectIdSchema.optional(),
  })
  .strict();

export const createGradeSchema = z
  .object({
    submissionId: objectIdSchema,
    score: z.coerce.number().min(0, 'Score cannot be negative').max(10000),
    feedback: z.string().trim().max(2000).default(''),
  })
  .strict();

export const updateGradeSchema = z
  .object({
    score: z.coerce.number().min(0, 'Score cannot be negative').max(10000).optional(),
    feedback: z.string().trim().max(2000).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0, 'Supply at least one field to update');

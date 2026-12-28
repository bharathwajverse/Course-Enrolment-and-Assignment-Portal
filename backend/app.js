import cors from 'cors';
import express from 'express';
import { rateLimit } from 'express-rate-limit';
import { errorHandler } from './middleware/error.middleware.js';
import { requestLogger } from './middleware/logger.middleware.js';
import { adminRouter } from './routes/admin.routes.js';
import { assignmentsRouter } from './routes/assignments.routes.js';
import { authRouter } from './routes/auth.routes.js';
import { coursesRouter } from './routes/courses.routes.js';
import { enrolmentsRouter } from './routes/enrolments.routes.js';
import { gradesRouter } from './routes/grades.routes.js';
import { submissionsRouter } from './routes/submissions.routes.js';
import { createHttpError } from './utils/http.js';

const app = express();

app.disable('x-powered-by');

app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  next();
});

const rawOrigins = process.env.CORS_ORIGIN || '';
const allowedOrigins = rawOrigins
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

if (allowedOrigins.length === 0 && process.env.NODE_ENV !== 'production') {
  allowedOrigins.push('http://localhost:5173');
}

app.use(
  cors({
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      const normalized = origin.replace(/\/+$/, '');
      if (allowedOrigins.includes(normalized)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
  })
);

const limiter = rateLimit({
  windowMs: 60_000,
  limit: 300,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  handler: (_req, _res, next) =>
    next(createHttpError(429, 'Too many requests. Please try again in one minute.')),
});

app.use(limiter);
app.use(express.json({ limit: '64kb' }));
app.use(requestLogger);

app.get('/api/health', (_req, res) => {
  res.status(200).json({
    success: true,
    data: { status: 'ok', phase: 'v2-mongodb' },
    message: 'Course Enrolment and Assignment Portal API is running',
  });
});

app.use('/api/auth', authRouter);
app.use('/api/admin', adminRouter);
app.use('/api/courses', coursesRouter);
app.use('/api/enrolments', enrolmentsRouter);
app.use('/api/assignments', assignmentsRouter);
app.use('/api/submissions', submissionsRouter);
app.use('/api/grades', gradesRouter);

// Express 5 safe 404 handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

app.use(errorHandler);

export default app;

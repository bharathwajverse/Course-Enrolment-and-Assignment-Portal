const express = require('express');
const { rateLimit } = require('express-rate-limit');
const path = require('node:path');
const { fail, requestLogger, errorHandler } = require('./http');
const { authRouter, authenticate } = require('./auth');
const courseRoutes = require('./routes/courses');
const enrolmentRoutes = require('./routes/enrolments');
const assignmentRoutes = require('./routes/assignments');
const submissionRoutes = require('./routes/submissions');
const gradeRoutes = require('./routes/grades');

function createApp({ store, jwtSecret, dataDir, rateLimitMax = 300 }) {
  if (!jwtSecret || Buffer.byteLength(jwtSecret) < 32) throw new Error('Set JWT_SECRET to at least 32 bytes');
  const app = express();
  const logDir = path.join(dataDir, 'logs');
  app.disable('x-powered-by');
  app.use((req, res, next) => { res.set('X-Content-Type-Options', 'nosniff'); res.set('Cache-Control', 'no-store'); next(); });
  app.use(requestLogger(logDir));
  const throttle = limit => rateLimit({ windowMs: 60000, limit, standardHeaders: 'draft-7', legacyHeaders: false,
    handler: (req, res, next) => next(fail(429, 'Too many requests. Try again in one minute.')) });
  app.use(throttle(rateLimitMax));
  app.use(express.json({ limit: '32kb' }));
  app.use('/auth', throttle(Math.min(40, rateLimitMax)), authRouter({ store, jwtSecret }));
  app.use(authenticate({ store, jwtSecret }));
  app.use('/courses', courseRoutes(store, dataDir));
  app.use('/enrolments', enrolmentRoutes(store));
  app.use('/assignments', assignmentRoutes(store));
  app.use('/submissions', submissionRoutes(store, dataDir));
  app.use('/grades', gradeRoutes(store));
  app.use((req, res, next) => next(fail(404, 'Endpoint not found')));
  app.use(errorHandler(logDir));
  return app;
}
module.exports = { createApp };

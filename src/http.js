const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { ZodError } = require('zod');
const multer = require('multer');

function fail(status, message) {
  return Object.assign(new Error(message), { status });
}
function ok(res, data, status = 200, pagination) {
  res.status(status).json({ success: true, data, error: null, ...(pagination && { pagination }) });
}
async function audit(dir, file, entry) {
  try {
    await fs.mkdir(dir, { recursive: true });
    await fs.appendFile(path.join(dir, file), JSON.stringify({ time: new Date().toISOString(), ...entry }) + '\n', { mode: 0o600 });
  } catch {
    console.error('Portal log write failed');
  }
}
function requestLogger(dir) {
  return (req, res, next) => {
    req.requestId = randomUUID();
    res.setHeader('X-Request-Id', req.requestId);
    res.on('finish', () => void audit(dir, 'requests.log', {
      id: req.requestId, method: req.method, route: req.route?.path || 'unmatched', status: res.statusCode
    }));
    next();
  };
}
function errorHandler(dir) {
  return async (err, req, res, next) => {
    const validation = err instanceof ZodError;
    const upload = err instanceof multer.MulterError;
    const status = validation || upload ? 400 : Number.isInteger(err.status) && err.status >= 400 && err.status <= 599 ? err.status : 500;
    const message = validation ? err.issues.map(issue => (issue.path.join('.') || 'request') + ': ' + issue.message).join(', ')
      : upload ? 'Upload is missing, unexpected or exceeds the file limit'
      : err.type === 'entity.parse.failed' ? 'Malformed JSON'
      : status >= 500 ? 'Internal server error' : err.message;
    await audit(dir, 'errors.log', { id: req.requestId, status, type: err.name, route: req.route?.path || 'unmatched' });
    if (res.headersSent) return next(err);
    res.status(status).json({ success: false, data: null, error: message });
  };
}
async function required(store, resource, id) {
  const row = await store.get(resource, id);
  if (!row) throw fail(404, 'Record not found');
  return row;
}
module.exports = { fail, ok, required, audit, requestLogger, errorHandler };

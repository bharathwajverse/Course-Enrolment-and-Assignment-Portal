const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { pipeline } = require('node:stream/promises');
const { ok, fail, required } = require('../http');
const { id, uploadFields, empty } = require('../validation');
const { checkAccess } = require('./access');

function filePath(dataDir, assignmentId, fileKey) {
  return path.join(dataDir, 'submissions', id.parse(assignmentId), id.parse(fileKey));
}
function validateFile(file) {
  if (!file || !file.size) throw fail(400, 'A non-empty file is required');
  const fileName = path.win32.basename(file.originalname);
  if (!fileName || fileName.length > 160 || /[\x00-\x1F\x7F]/.test(fileName)) throw fail(400, 'Invalid filename');
  return fileName;
}
async function removeFile(target) {
  await fs.rm(target, { force: true });
}
function fileController(store, dataDir) {
  async function save(req, res, replace) {
    const fileName = validateFile(req.file);
    const fields = (replace ? empty : uploadFields).parse(req.body);
    const previous = replace ? await required(store, 'submissions', req.params.id) : null;
    const assignmentId = previous?.assignmentId || fields.assignmentId;
    const assignment = await required(store, 'assignments', assignmentId);
    const studentId = previous?.studentId || fields.studentId || (req.user.role === 'student' && req.user.id);
    if (!studentId) throw fail(400, 'studentId is required');
    await checkAccess(store, req.user, 'submissions', { assignmentId, studentId }, 'write');
    if (Date.parse(assignment.dueAt) <= Date.now()) throw fail(409, 'Assignment deadline has passed');
    const enrolled = await store.list('enrolments', { courseId: assignment.courseId, studentId, status: 'active' });
    if (!enrolled.length) throw fail(403, 'Active enrolment is required');
    const fileKey = randomUUID();
    const destination = filePath(dataDir, assignmentId, fileKey);
    await fs.mkdir(path.dirname(destination), { recursive: true });
    await fs.writeFile(destination, req.file.buffer, { flag: 'wx', mode: 0o600 }).catch(async error => {
      if (error.code !== 'EEXIST') await removeFile(destination);
      throw error;
    });
    const values = { fileName, fileKey, submittedAt: new Date().toISOString() };
    let saved;
    try {
      if (Date.parse(values.submittedAt) >= Date.parse(assignment.dueAt)) throw fail(409, 'Assignment deadline has passed');
      saved = replace ? await store.update('submissions', previous.id, values)
        : await store.create('submissions', { id: randomUUID(), studentId, assignmentId, ...values });
      if (!saved) throw fail(404, 'Submission no longer exists');
    } catch (error) {
      await removeFile(destination);
      throw error;
    }
    if (previous) await removeFile(filePath(dataDir, assignmentId, previous.fileKey));
    ok(res, saved, replace ? 200 : 201);
  }
  return {
    create: (req, res) => save(req, res, false),
    update: (req, res) => save(req, res, true),
    download: async (req, res) => {
      const row = await required(store, 'submissions', req.params.id);
      await checkAccess(store, req.user, 'submissions', row, 'read');
      const file = await fs.open(filePath(dataDir, row.assignmentId, row.fileKey), 'r');
      try {
        res.attachment(row.fileName).type('application/octet-stream');
        await pipeline(file.createReadStream(), res);
      } finally {
        await file.close();
      }
    },
    delete: async (req, res) => {
      empty.parse(req.body || {});
      const row = await required(store, 'submissions', req.params.id);
      await checkAccess(store, req.user, 'submissions', row, 'write');
      await store.remove('submissions', row.id);
      await removeFile(filePath(dataDir, row.assignmentId, row.fileKey));
      res.status(204).end();
    }
  };
}
module.exports = { fileController };

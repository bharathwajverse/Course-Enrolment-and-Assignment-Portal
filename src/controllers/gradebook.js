const fs = require('node:fs/promises');
const path = require('node:path');
const { Readable, Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { required, fail, audit } = require('../http');
const { checkAccess } = require('./access');

const header = 'Student,Assignment,Score,Maximum score\r\n';
function csvCell(input) {
  const value = String(input);
  const safe = /^\s*[=+\-@]/.test(value) || /^[\t\r\n]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}
function csvTransform() {
  let line = 0;
  return new Transform({
    writableObjectMode: true,
    transform(row, _encoding, callback) {
      line++;
      if (typeof row.studentName !== 'string' || typeof row.assignmentTitle !== 'string'
        || !Number.isFinite(row.score) || !Number.isFinite(row.maxScore)) {
        return callback(Object.assign(fail(500, 'Invalid gradebook row'), { badRow: line }));
      }
      const values = [row.studentName, row.assignmentTitle, row.score, row.maxScore];
      callback(null, (line === 1 ? header : '') + values.map(csvCell).join(',') + '\r\n');
    },
    flush(callback) { callback(null, line ? undefined : header); }
  });
}
function exportGradebook(store, dataDir) {
  return async (req, res) => {
    const course = await required(store, 'courses', req.params.id);
    await checkAccess(store, req.user, 'courses', course, 'write');
    const exportsDir = path.join(dataDir, 'exports');
    await fs.mkdir(exportsDir, { recursive: true });
    const temporary = await fs.mkdtemp(path.join(exportsDir, 'grades-'));
    try {
      const name = path.join(temporary, 'gradebook.csv');
      const file = await fs.open(name, 'wx', 0o600);
      try {
        await pipeline(Readable.from(store.gradeRows(course.id)), csvTransform(), file.createWriteStream());
      } finally {
        await file.close();
      }
      const output = await fs.open(name, 'r');
      try {
        res.attachment('gradebook-' + course.id + '.csv').type('text/csv');
        await pipeline(output.createReadStream(), res);
      } finally {
        await output.close();
      }
    } catch (error) {
      if (error.badRow) await audit(path.join(dataDir, 'logs'), 'errors.log', { courseId: course.id, rejectedGradeRow: error.badRow });
      throw error;
    } finally {
      await fs.rm(temporary, { recursive: true, force: true });
    }
  };
}
module.exports = { csvCell, csvTransform, exportGradebook };

'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, readdir, readFile, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const { databaseConfig } = require('../src/config');
const { csvCell, csvTransform, exportGradebook } = require('../src/controllers/gradebook');

test('databaseConfig validates drivers and required MongoDB URI', async () => {
  const sqlite = await databaseConfig({ DATA_DIR: 'data' });
  assert.equal(sqlite.driver, 'sqlite');
  await assert.rejects(databaseConfig({ DB_DRIVER: 'postgres' }), /DB_DRIVER/);
  await assert.rejects(databaseConfig({ DB_DRIVER: 'mongodb' }), /MONGODB_URI/);
  const mongo = await databaseConfig({ DB_DRIVER: 'mongodb', MONGODB_URI: 'mongodb://localhost:27017/test' });
  assert.equal(mongo.driver, 'mongodb');
  assert.equal(mongo.mongoDb, 'lg4_course_portal');
});

test('csvCell escapes CSV quotes and spreadsheet formula prefixes', () => {
  assert.equal(csvCell('=SUM(A1)'), '"\'=SUM(A1)"');
  assert.equal(csvCell('Alice "A"'), '"Alice ""A"""');
  assert.equal(csvCell(95), '"95"');
});

test('csvTransform handles empty streams and rejects malformed rows with line number', async () => {
  const emptyChunks = [];
  await pipeline(Readable.from([]), csvTransform(), async function (source) {
    for await (const chunk of source) emptyChunks.push(chunk.toString());
  });
  assert.equal(emptyChunks.join(''), 'Student,Assignment,Score,Maximum score\r\n');

  await assert.rejects(
    pipeline(
      Readable.from([{ studentName: 'Bob', assignmentTitle: 'Lab', score: 'NaN', maxScore: 100 }]),
      csvTransform(),
      async function (source) {
        for await (const _ of source) {}
      }
    ),
    err => err.status === 500 && err.badRow === 1
  );
});

test('csvTransform streams 10,000+ rows in bounded chunks with header', async () => {
  const totalRows = 10000;
  async function* generateRows() {
    for (let i = 1; i <= totalRows; i++) {
      yield { studentName: 'Student ' + i, assignmentTitle: 'Lab ' + (i % 5), score: i % 101, maxScore: 100 };
    }
  }
  let lines = 0;
  let tail = '';
  await pipeline(Readable.from(generateRows()), csvTransform(), async function (source) {
    for await (const chunk of source) {
      const text = tail + chunk.toString();
      const parts = text.split('\r\n');
      tail = parts.pop();
      lines += parts.length;
    }
  });
  assert.equal(tail, '');
  assert.equal(lines, totalRows + 1);
});

test('exportGradebook logs rejected gradebook rows to errors.log and cleans temp folder', async t => {
  const dataDir = await mkdtemp(path.join(tmpdir(), 'lg4-gradebook-'));
  t.after(() => rm(dataDir, { recursive: true, force: true }));
  const fakeStore = {
    async get(resource, id) {
      return resource === 'courses' ? { id, facultyId: 'fac-1', title: 'Systems' } : null;
    },
    async *gradeRows() {
      yield { studentName: 'Student', assignmentTitle: 'HW1', score: null, maxScore: 10 };
    }
  };
  const handler = exportGradebook(fakeStore, dataDir);
  const req = { params: { id: 'course-1' }, user: { id: 'fac-1', role: 'faculty' } };
  const res = { attachment() { return this; }, type() { return this; } };
  await assert.rejects(handler(req, res), err => err.badRow === 1);
  const log = await readFile(path.join(dataDir, 'logs', 'errors.log'), 'utf8');
  assert.match(log, /rejectedGradeRow/);
  const leftoverExports = await readdir(path.join(dataDir, 'exports'));
  assert.equal(leftoverExports.length, 0);
});

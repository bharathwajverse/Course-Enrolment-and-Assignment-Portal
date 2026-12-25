'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { mkdtemp, readdir, readFile, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const jwt = require('jsonwebtoken');
const { registerSchema } = require('../src/validation');
const { createApp } = require('../src/app');
const { createUser } = require('../src/auth');
const { openStore } = require('../src/stores');

test('student registration rejects a requested privileged role', () => {
  const result = registerSchema.safeParse({ name: 'Alex', email: 'alex@example.com', password: 'course-demo-2026', role: 'admin' });
  assert.equal(result.success, false);
});

test('auth expiry, malformed inputs, log redaction and upload cleanup', async t => {
  const dataDir = await mkdtemp(path.join(tmpdir(), 'lg4-sec-'));
  const store = await openStore({ driver: 'sqlite', sqlitePath: ':memory:' });
  const jwtSecret = randomBytes(32).toString('hex');
  const app = createApp({ store, jwtSecret, dataDir, rateLimitMax: 1000 });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    await store.close();
    await rm(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  });

  const base = 'http://127.0.0.1:' + server.address().port;
  const facultyPassword = 'SecCheckPassword!2026';
  const faculty = await createUser(store, { name: 'Dr Rao', email: 'sec.faculty@example.org', password: facultyPassword, role: 'faculty' });
  const loginRes = await fetch(base + '/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: faculty.email, password: facultyPassword })
  });
  assert.equal(loginRes.status, 200);
  const { data: { token } } = await loginRes.json();

  const expiredToken = jwt.sign({}, jwtSecret, { subject: faculty.id, expiresIn: -10, algorithm: 'HS256', issuer: 'lg4-portal' });
  const expiredRes = await fetch(base + '/courses', { headers: { Authorization: 'Bearer ' + expiredToken } });
  assert.equal(expiredRes.status, 401);
  assert.equal((await expiredRes.json()).error, 'Token is invalid or expired');

  const malformedJsonRes = await fetch(base + '/courses', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: '{bad'
  });
  assert.equal(malformedJsonRes.status, 400);
  assert.equal((await malformedJsonRes.json()).error, 'Malformed JSON');

  const malformedIdRes = await fetch(base + '/courses/not-a-uuid', {
    headers: { Authorization: 'Bearer ' + token }
  });
  assert.equal(malformedIdRes.status, 400);

  const missingRouteRes = await fetch(base + '/unknown-route', {
    headers: { Authorization: 'Bearer ' + token }
  });
  assert.equal(missingRouteRes.status, 404);

  const courseRes = await fetch(base + '/courses', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Security Lab', department: 'CSE', credits: 3, capacity: 5, startDate: '2030-01-01' })
  });
  const courseId = (await courseRes.json()).data.id;

  const emptyPatchRes = await fetch(base + '/courses/' + courseId, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({})
  });
  assert.equal(emptyPatchRes.status, 400);

  const missingParentRes = await fetch(base + '/assignments', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ courseId: randomUUID(), title: 'Orphan', dueAt: '2030-02-01T00:00:00.000Z', maxScore: 10 })
  });
  assert.equal(missingParentRes.status, 404);

  // Per-assignment layout and rejected late upload leaves no orphan file on disk
  const studentPassword = 'StudentPassword!2026';
  await fetch(base + '/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Student Sec', email: 'sec.student@example.org', password: studentPassword })
  });
  const studentToken = (await (await fetch(base + '/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'sec.student@example.org', password: studentPassword })
  })).json()).data.token;

  await fetch(base + '/enrolments', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + studentToken, 'Content-Type': 'application/json' },
    body: JSON.stringify({ courseId })
  });
  const pastAssignment = (await (await fetch(base + '/assignments', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ courseId, title: 'Closed', dueAt: '2000-01-01T00:00:00.000Z', maxScore: 10 })
  })).json()).data;

  const lateForm = new FormData();
  lateForm.set('assignmentId', pastAssignment.id);
  lateForm.set('file', new Blob(['late'], { type: 'text/plain' }), 'late.txt');
  const lateRes = await fetch(base + '/submissions', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + studentToken },
    body: lateForm
  });
  assert.equal(lateRes.status, 409);
  const subDirEntries = await readdir(path.join(dataDir, 'submissions')).catch(() => []);
  assert.equal(subDirEntries.length, 0);

  // Logs must record requests and errors without disclosing secrets or raw tokens
  await new Promise(resolve => setTimeout(resolve, 50));
  const reqLog = await readFile(path.join(dataDir, 'logs', 'requests.log'), 'utf8');
  const errLog = await readFile(path.join(dataDir, 'logs', 'errors.log'), 'utf8');
  assert.ok(reqLog.trim().split('\n').length >= 8);
  assert.ok(errLog.trim().split('\n').length >= 5);
  for (const sensitive of [facultyPassword, studentPassword, jwtSecret, token, expiredToken, studentToken]) {
    assert.equal(reqLog.includes(sensitive), false);
    assert.equal(errLog.includes(sensitive), false);
  }
});

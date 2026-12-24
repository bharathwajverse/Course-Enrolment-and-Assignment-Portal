'use strict';

const assert = require('node:assert/strict');
const { randomBytes, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { createApp } = require('../../src/app');
const { createUser } = require('../../src/auth');
const { openStore } = require('../../src/stores');

async function startPortal(t, settings) {
  const dataDir = await mkdtemp(path.join(tmpdir(), 'lg4-http-'));
  const store = await openStore(settings);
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
  async function call(method, route, code, token, body) {
    const headers = token ? { Authorization: 'Bearer ' + token } : {};
    const multipart = body instanceof FormData;
    if (body && !multipart) headers['Content-Type'] = 'application/json';
    const res = await fetch(base + route, {
      method, headers, body: multipart ? body : JSON.stringify(body)
    });
    const text = await res.text();
    assert.equal(res.status, code, method + ' ' + route + ' returned ' + res.status + ': ' + text);
    if (!text || !res.headers.get('content-type')?.includes('application/json')) return text;
    const envelope = JSON.parse(text);
    assert.equal(envelope.success, code < 400);
    if (code >= 400) assert.ok(envelope.error);
    return envelope;
  }
  return { call, store };
}

const fileContent = 'Submission containing a UTF-8 character: ' + String.fromCodePoint(0x2713);
function upload(id, content = fileContent) {
  const form = new FormData();
  if (id) form.set('assignmentId', id);
  form.set('file', new Blob([content], { type: 'text/plain' }), 'answer.txt');
  return form;
}

async function exercisePortal(t, settings) {
  const { call, store } = await startPortal(t, settings);
  const password = randomBytes(20).toString('hex');
  async function identity(role, name) {
    const email = randomUUID() + '@example.org';
    const account = { email, name, password };
    if (role === 'student') {
      const registered = await call('POST', '/auth/register', 201, null, account);
      assert.equal(registered.data.role, 'student');
      assert.equal(registered.data.passwordHash, undefined);
      await call('POST', '/auth/register', 409, null, account);
    } else await createUser(store, { ...account, role });
    const result = await call('POST', '/auth/login', 200, null, { email, password });
    return { ...result.data.user, token: result.data.token };
  }
  const teacher = await identity('faculty', 'Dr Rao');
  const otherTeacher = await identity('faculty', 'Dr Okafor');
  const student = await identity('student', 'Student One');
  const outsider = await identity('student', 'Student Two');
  const admin = await identity('admin', 'Administrator');

  await t.test('registration, bearer authentication and input validation', async () => {
    await call('POST', '/auth/register', 400, null, { name: 'Test', email: 'a@example.org', role: 'admin', password });
    await call('POST', '/auth/login', 401, null, { email: teacher.email, password: password + 'x' });
    await call('GET', '/courses', 401);
    await call('GET', '/courses', 401, 'invalid-token');
    await call('GET', '/courses?page=0', 400, student.token);
    await call('GET', '/courses?sort=unknown', 400, student.token);
    await call('POST', '/courses', 400, teacher.token, { title: 'Incomplete' });
    await call('POST', '/courses', 403, student.token, {});
    await call('GET', '/courses/' + randomUUID(), 404, teacher.token);
  });
  const course = (await call('POST', '/courses', 201, teacher.token, {
    title: 'Server Design', department: 'CSE', credits: 3, capacity: 1, startDate: '2030-01-01'
  })).data;
  const enrolment = (await call('POST', '/enrolments', 201, student.token, { courseId: course.id })).data;
  const assignment = (await call('POST', '/assignments', 201, teacher.token, {
    courseId: course.id, title: 'Routing', maxScore: 100, dueAt: new Date(Date.now() + 86400000).toISOString()
  })).data;
  await t.test('ownership, capacity and combined faculty-name search', async () => {
    await call('PATCH', '/courses/' + course.id, 403, otherTeacher.token, { title: 'Other' });
    await call('POST', '/enrolments', 409, outsider.token, { courseId: course.id });
    const result = await call('GET', '/courses?search=rAo&department=CSE&credits=3&seatsLeft=0&sort=enrolmentCount&order=desc&page=1&limit=1', 200, student.token);
    assert.equal(result.data[0].id, course.id);
    assert.equal(result.pagination.total, 1);
    const empty = await call('GET', '/courses?page=2&limit=1', 200, student.token);
    assert.deepEqual(empty.data, []);
    const own = await call('GET', '/enrolments', 200, outsider.token);
    assert.ok(!own.data.some(row => row.id === enrolment.id));
    await call('GET', '/enrolments/' + enrolment.id, 200, admin.token);
  });

  const submission = (await call('POST', '/submissions', 201, student.token, upload(assignment.id))).data;
  const submissionPath = '/submissions/' + submission.id;
  await t.test('upload, protected download and replacement', async () => {
    const downloaded = await call('GET', submissionPath + '/file', 200, student.token);
    assert.equal(downloaded, fileContent);
    await call('GET', submissionPath + '/file', 403, outsider.token);
    await call('PATCH', submissionPath, 200, student.token, upload(null, 'revised'));
    assert.equal(await call('GET', submissionPath + '/file', 200, teacher.token), 'revised');
  });
  const grade = (await call('POST', '/grades', 201, teacher.token, {
    submissionId: submission.id, score: 85, feedback: 'Well argued'
  })).data;
  await t.test('grade limits, student visibility and gradebook stream', async () => {
    await call('PATCH', '/grades/' + grade.id, 400, teacher.token, { score: -1 });
    await call('PATCH', '/grades/' + grade.id, 409, teacher.token, { score: 101 });
    await call('PATCH', '/grades/' + grade.id, 200, teacher.token, { score: 87 });
    await call('GET', '/grades/' + grade.id, 200, student.token);
    await call('GET', '/grades/' + grade.id, 403, outsider.token);
    await call('GET', '/courses/' + course.id + '/gradebook.csv', 403, student.token);
    const csv = await call('GET', '/courses/' + course.id + '/gradebook.csv', 200, teacher.token);
    assert.match(csv, /87/);
    assert.match(csv, /Routing/);
  });
  await t.test('full lifecycle, relationship protection and late uploads', async () => {
    await call('DELETE', '/courses/' + course.id, 409, teacher.token);
    await call('PATCH', '/assignments/' + assignment.id, 200, teacher.token, { dueAt: '2000-01-01T00:00:00.000Z' });
    await call('DELETE', '/grades/' + grade.id, 204, teacher.token);
    await call('DELETE', submissionPath, 204, student.token);
    await call('POST', '/submissions', 409, student.token, upload(assignment.id));
    await call('DELETE', '/assignments/' + assignment.id, 204, teacher.token);
    await call('DELETE', '/enrolments/' + enrolment.id, 204, student.token);
    await call('DELETE', '/courses/' + course.id, 204, teacher.token);
    await call('GET', '/courses/' + course.id, 404, admin.token);
  });
}

module.exports = { exercisePortal, startPortal };

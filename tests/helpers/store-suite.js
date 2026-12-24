'use strict';

const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

async function exercise(store) {
  const create = (resource, row) => store.create(resource, { id: randomUUID(), ...row });
  const person = (name, role) => create('users', {
    name, email: name + '@example.test', passwordHash: 'test-hash', role
  });
  const faculty = await person('Prof', 'faculty');
  const students = await Promise.all([person('One', 'student'), person('Two', 'student')]);
  const course = await create('courses', {
    title: 'Math 100%', department: 'Science', credits: 3,
    startDate: '2027-01-01', capacity: 1, facultyId: faculty.id
  });
  const enrol = student => create('enrolments', { courseId: course.id, studentId: student.id, status: 'active' });
  const seats = await Promise.allSettled(students.map(enrol));
  assert.equal(seats.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal(seats.find(r => r.status === 'rejected').reason.status, 409);
  const winning = seats.find(r => r.status === 'fulfilled').value;
  assert.equal((await store.list('enrolments', { studentId: winning.studentId }))[0].courseTitle, course.title);
  assert.equal((await store.queryCourses({ search: 'PROF', department: 'Science', credits: 3, seatsLeft: 0, sort: 'enrolmentCount', order: 'desc', page: 1, limit: 10 })).items[0].seatsLeft, 0);
  assert.equal((await store.queryCourses({ search: '100%' })).total, 1);
  assert.equal((await store.queryCourses({ seatsLeft: 1 })).total, 0);
  const assignment = await create('assignments', {
    courseId: course.id, title: 'Essay', maxScore: 10, dueAt: new Date(Date.now() + 86400000).toISOString()
  });
  const submission = await create('submissions', {
    assignmentId: assignment.id, studentId: winning.studentId, fileKey: randomUUID(),
    fileName: 'Essay.txt', submittedAt: new Date().toISOString()
  });
  const grade = { submissionId: submission.id, score: 9, feedback: 'Clear' };
  await assert.rejects(create('grades', { ...grade, score: 11 }), { status: 409 });
  const saved = await create('grades', grade);
  await assert.rejects(store.update('submissions', submission.id, { fileKey: randomUUID() }), { status: 409 });
  const rows = [];
  for await (const row of store.gradeRows(course.id)) rows.push(row);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].maxScore, 10);
  assert.equal(rows[0].assignmentTitle, 'Essay');
  await assert.rejects(store.remove('courses', course.id), { status: 409 });
  assert.equal((await store.findUserByEmail(faculty.email)).id, faculty.id);
  assert.equal((await store.update('grades', saved.id, { score: 8 })).score, 8);
  await store.remove('grades', saved.id);
  await store.remove('submissions', submission.id);
  await store.remove('assignments', assignment.id);
  await store.update('enrolments', winning.id, { status: 'withdrawn' });
  assert.equal((await store.get('courses', course.id)).seatsLeft, 1);
  await store.remove('enrolments', winning.id);
  await store.remove('courses', course.id);
  assert.equal(await store.get('courses', course.id), null);
}

module.exports = { exercise };

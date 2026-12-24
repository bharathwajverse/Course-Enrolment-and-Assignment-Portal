'use strict';

const fields = {
  users: ['id', 'name', 'email', 'passwordHash', 'role'],
  courses: ['id', 'title', 'facultyId', 'department', 'credits', 'capacity', 'startDate'],
  enrolments: ['id', 'courseId', 'studentId', 'status'],
  assignments: ['id', 'courseId', 'title', 'dueAt', 'maxScore'],
  submissions: ['id', 'assignmentId', 'studentId', 'fileKey', 'fileName', 'submittedAt'],
  grades: ['id', 'submissionId', 'score', 'feedback']
};
const links = {
  courses: {facultyId:'users'},
  enrolments: {courseId:'courses',studentId:'users'},
  assignments: {courseId:'courses'},
  submissions: {assignmentId:'assignments',studentId:'users'},
  grades: {submissionId:'submissions'}
};
function conflict(message) {
  return Object.assign(new Error(message), {status:409});
}
function keys(resource, object = {}) {
  if (!Object.hasOwn(fields,resource) || Object.keys(object).some(k=>!fields[resource].includes(k))) {
    throw new TypeError('Unknown repository resource or field');
  }
  return Object.keys(object);
}
async function checkLinks(tx, resource, row, previous) {
  for (const [column, target] of Object.entries(links[resource] || {})) {
    if (previous && row[column] !== previous[column]) throw conflict('Resource relationships are immutable');
    const parent = await tx.get(target,row[column]);
    if (!parent) throw conflict('Referenced record does not exist');
    if (column === 'facultyId' && parent.role !== 'faculty') throw conflict('A faculty account is required');
    if (column === 'studentId' && parent.role !== 'student') throw conflict('A student account is required');
  }
}
async function validateWrite(tx, resource, row, previous) {
  await checkLinks(tx,resource,row,previous);
  if (resource === 'courses' && previous) {
    const count = await tx.count('enrolments',{courseId:row.id,status:'active'});
    if (row.capacity < count) throw conflict('Capacity is below current enrolment');
  }
  if (resource === 'enrolments' && row.status === 'active' && previous?.status !== 'active') {
    const course = await tx.get('courses',row.courseId);
    const count = await tx.count('enrolments',{courseId:course.id,status:'active'});
    if (count >= course.capacity) throw conflict('Course has no seats left');
  }
  if (resource === 'submissions') {
    const assignment = await tx.get('assignments',row.assignmentId);
    if (Date.parse(assignment.dueAt) <= Date.now()) throw conflict('Assignment deadline has passed');
    if (!await tx.count('enrolments',{courseId:assignment.courseId,studentId:row.studentId,status:'active'})) {
      throw conflict('An active enrolment is required');
    }
    if (previous && await tx.count('grades',{submissionId:row.id})) throw conflict('Submission is graded');
  }
  if (resource === 'grades') {
    const submission = await tx.get('submissions',row.submissionId);
    const assignment = await tx.get('assignments',submission.assignmentId);
    if (row.score > assignment.maxScore) throw conflict('Score exceeds assignment maximum');
  }
  if (resource === 'assignments' && previous && previous.maxScore > row.maxScore) {
    if (await tx.hasScoreAbove(row.id,row.maxScore)) throw conflict('Existing grade exceeds proposed maximum');
  }
}
async function checkDelete(tx, resource, id) {
  for (const [child, columns] of Object.entries(links)) {
    for (const [column, target] of Object.entries(columns)) {
      if (target === resource && await tx.count(child,{[column]:id})) {
        throw conflict('Remove dependent ' + child + ' first');
      }
    }
  }
}
function mutations(transaction) {
  return {
    create(resource, row) {
      keys(resource,row);
      return transaction(async tx=>{
        await validateWrite(tx,resource,row,null);
        return tx.insert(resource,row);
      });
    },
    update(resource, id, patch) {
      keys(resource,patch);
      if (Object.hasOwn(patch,'id')) throw conflict('Identifier is immutable');
      return transaction(async tx=>{
        const previous = await tx.get(resource,id);
        if (!previous) return null;
        await validateWrite(tx,resource,{...previous,...patch},previous);
        return tx.change(resource,id,patch);
      });
    },
    remove(resource, id) {
      keys(resource);
      return transaction(async tx=>{
        const previous = await tx.get(resource,id);
        if (!previous) return null;
        await checkDelete(tx,resource,id);
        await tx.delete(resource,id);
        return previous;
      });
    }
  };
}
module.exports = { fields, keys, conflict, mutations };

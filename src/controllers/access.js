const { required, fail } = require('../http');

const everyone = ['admin', 'faculty', 'student'];
const staff = ['admin', 'faculty'];
const learners = ['admin', 'student'];
const writeRoles = { courses: staff, enrolments: learners, assignments: staff, submissions: learners, grades: staff };

async function lineage(store, resource, row) {
  switch (resource) {
    case 'courses': return { course: row };
    case 'enrolments':
    case 'assignments': return { course: await required(store, 'courses', row.courseId), studentId: row.studentId };
    case 'submissions': {
      const assignment = await required(store, 'assignments', row.assignmentId);
      return { course: await required(store, 'courses', assignment.courseId), assignment, studentId: row.studentId };
    }
    case 'grades': return lineage(store, 'submissions', await required(store, 'submissions', row.submissionId));
    default: throw new Error('Unknown resource');
  }
}
async function canAccess(store, user, resource, row, action) {
  if (user.role === 'admin') return true;
  if (resource === 'courses' && action === 'read') return true;
  if (resource === 'enrolments' && user.role === 'student') return row.studentId === user.id;
  const { course, studentId } = await lineage(store, resource, row);
  if (user.role === 'faculty') return course.facultyId === user.id;
  if (resource === 'assignments' && action === 'read') {
    const records = await store.list('enrolments', { courseId: course.id, studentId: user.id, status: 'active' });
    return records.length > 0;
  }
  return Boolean(studentId && studentId === user.id);
}
async function checkAccess(store, user, resource, row, action) {
  if (!await canAccess(store, user, resource, row, action)) throw fail(403, 'You do not have access to this record');
}
module.exports = { everyone, staff, learners, writeRoles, lineage, canAccess, checkAccess };

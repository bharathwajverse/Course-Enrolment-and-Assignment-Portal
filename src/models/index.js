'use strict';

const { userSchema } = require('./User');
const { courseSchema } = require('./Course');
const { enrolmentSchema } = require('./Enrolment');
const { assignmentSchema } = require('./Assignment');
const { submissionSchema } = require('./Submission');
const { gradeSchema } = require('./Grade');

function registerModels(connection) {
  return {
    users: connection.model('User', userSchema),
    courses: connection.model('Course', courseSchema),
    enrolments: connection.model('Enrolment', enrolmentSchema),
    assignments: connection.model('Assignment', assignmentSchema),
    submissions: connection.model('Submission', submissionSchema),
    grades: connection.model('Grade', gradeSchema)
  };
}

module.exports = { registerModels };

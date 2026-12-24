PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  passwordHash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','faculty','student'))
);
CREATE TABLE IF NOT EXISTS courses (
  id TEXT PRIMARY KEY NOT NULL, title TEXT NOT NULL, facultyId TEXT NOT NULL REFERENCES users(id),
  department TEXT NOT NULL, credits INTEGER NOT NULL CHECK(credits>0), capacity INTEGER NOT NULL CHECK(capacity>0),
  startDate TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS enrolments (
  id TEXT PRIMARY KEY NOT NULL, courseId TEXT NOT NULL REFERENCES courses(id),
  studentId TEXT NOT NULL REFERENCES users(id), status TEXT NOT NULL CHECK(status IN ('active','withdrawn')),
  UNIQUE(courseId,studentId)
);
CREATE TABLE IF NOT EXISTS assignments (
  id TEXT PRIMARY KEY NOT NULL, courseId TEXT NOT NULL REFERENCES courses(id),
  title TEXT NOT NULL, dueAt TEXT NOT NULL, maxScore REAL NOT NULL CHECK(maxScore>0)
);
CREATE TABLE IF NOT EXISTS submissions (
  id TEXT PRIMARY KEY NOT NULL, assignmentId TEXT NOT NULL REFERENCES assignments(id),
  studentId TEXT NOT NULL REFERENCES users(id), fileKey TEXT NOT NULL UNIQUE,
  fileName TEXT NOT NULL, submittedAt TEXT NOT NULL, UNIQUE(assignmentId,studentId)
);
CREATE TABLE IF NOT EXISTS grades (
  id TEXT PRIMARY KEY NOT NULL, submissionId TEXT NOT NULL UNIQUE REFERENCES submissions(id),
  score REAL NOT NULL CHECK(score>=0), feedback TEXT NOT NULL DEFAULT ''
);
CREATE INDEX IF NOT EXISTS assignment_course ON assignments(courseId);
CREATE INDEX IF NOT EXISTS course_faculty ON courses(facultyId);
CREATE INDEX IF NOT EXISTS enrolment_student ON enrolments(studentId);
CREATE INDEX IF NOT EXISTS submission_student ON submissions(studentId);

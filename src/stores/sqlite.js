'use strict';

const sqlite3 = require('sqlite3');
const { open } = require('sqlite');
const { readFile, mkdir } = require('node:fs/promises');
const path = require('node:path');
const { keys, conflict, mutations } = require('./common');

const courses = `SELECT c.*, u.name AS facultyName,
  COUNT(e.id) AS enrolmentCount, c.capacity - COUNT(e.id) AS seatsLeft
  FROM courses c JOIN users u ON u.id=c.facultyId
  LEFT JOIN enrolments e ON e.courseId=c.id AND e.status='active' GROUP BY c.id`;
const enrolments = `SELECT e.*, c.title AS courseTitle, u.name AS studentName
  FROM enrolments e JOIN courses c ON c.id=e.courseId JOIN users u ON u.id=e.studentId`;
const gradebook = `SELECT u.name AS studentName, a.title AS assignmentTitle, g.score, a.maxScore
  FROM grades g JOIN submissions s ON s.id=g.submissionId JOIN assignments a ON a.id=s.assignmentId
  JOIN users u ON u.id=s.studentId WHERE a.courseId=? ORDER BY a.title,u.name,g.id LIMIT ? OFFSET ?`;

function where(resource, filters) {
  const columns = keys(resource, filters);
  return columns.length ? ' WHERE ' + columns.map(k => k + '=?').join(' AND ') : '';
}

function plain(row) {
  return row ? { ...row } : null;
}

function transactions(db) {
  const get = async (r, id) => plain(await db.get('SELECT * FROM ' + r + ' WHERE id=?', id));
  return {
    get,
    async count(r, filters) {
      const row = await db.get('SELECT COUNT(*) AS n FROM ' + r + where(r, filters), ...Object.values(filters));
      return row.n;
    },
    hasScoreAbove(id, maxScore) {
      return db.get(
        'SELECT 1 FROM grades g JOIN submissions s ON s.id=g.submissionId WHERE s.assignmentId=? AND g.score>? LIMIT 1',
        id, maxScore
      );
    },
    async insert(r, row) {
      const columns = keys(r, row);
      await db.run(
        'INSERT INTO ' + r + ' (' + columns.join(',') + ') VALUES (' + columns.map(() => '?').join(',') + ')',
        ...Object.values(row)
      );
      return get(r, row.id);
    },
    async change(r, id, patch) {
      const sets = keys(r, patch).map(k => k + '=?');
      if (sets.length) {
        await db.run('UPDATE ' + r + ' SET ' + sets.join(',') + ' WHERE id=?', ...Object.values(patch), id);
      }
      return get(r, id);
    },
    delete(r, id) {
      return db.run('DELETE FROM ' + r + ' WHERE id=?', id);
    }
  };
}

async function queryCourses(db, options) {
  const { search, department, credits, seatsLeft, sort = 'startDate', order = 'asc', page = 1, limit = 20 } = options;
  const filters = [];
  const values = [];
  if (search) {
    filters.push('(instr(lower(title),lower(?))>0 OR instr(lower(facultyName),lower(?))>0)');
    values.push(search, search);
  }
  if (department) { filters.push('lower(department)=lower(?)'); values.push(department); }
  if (credits !== undefined) { filters.push('credits=?'); values.push(credits); }
  if (seatsLeft !== undefined) { filters.push('seatsLeft>=?'); values.push(seatsLeft); }
  const source = ' FROM (' + courses + ')' + (filters.length ? ' WHERE ' + filters.join(' AND ') : '');
  const total = (await db.get('SELECT COUNT(*) AS n' + source, ...values)).n;
  const column = sort === 'enrolmentCount' ? 'enrolmentCount' : 'startDate';
  const direction = order === 'desc' ? 'DESC' : 'ASC';
  const items = (await db.all(
    'SELECT *' + source + ' ORDER BY ' + column + ' ' + direction + ', id LIMIT ? OFFSET ?',
    ...values, limit, (page - 1) * limit
  )).map(plain);
  return { items, total, page, limit };
}

async function openSqlite(filename) {
  if (filename !== ':memory:') await mkdir(path.dirname(filename), { recursive: true });
  const schema = await readFile(path.join(__dirname, 'schema.sql'), 'utf8');
  const db = await open({ filename, driver: sqlite3.Database });
  await db.exec('PRAGMA busy_timeout=2500; PRAGMA journal_mode=WAL;');
  await db.exec(schema);
  const tx = transactions(db);
  let queue = Promise.resolve();
  function serial(work) {
    const result = queue.then(work);
    queue = result.catch(() => {});
    return result;
  }
  function transaction(fn) {
    return serial(async () => {
      await db.exec('BEGIN IMMEDIATE');
      try {
        const result = await fn(tx);
        await db.exec('COMMIT');
        return result;
      } catch (error) {
        await db.exec('ROLLBACK');
        if (error?.errno === 19 || error?.code === 'SQLITE_CONSTRAINT') {
          throw conflict('Record conflicts with a database constraint');
        }
        throw error;
      }
    });
  }
  async function list(r, filters = {}) {
    const predicate = where(r, filters);
    const source = r === 'courses' ? '(' + courses + ')' : r === 'enrolments' ? '(' + enrolments + ')' : r;
    return (await db.all('SELECT * FROM ' + source + predicate + ' ORDER BY id', ...Object.values(filters))).map(plain);
  }
  return {
    ...mutations(transaction),
    get: async (r, id) => (await serial(() => list(r, { id })))[0] || null,
    list: (r, filters) => serial(() => list(r, filters)),
    findUserByEmail: async email => (await serial(() => list('users', { email })))[0] || null,
    queryCourses: (options = {}) => serial(() => queryCourses(db, options)),
    async *gradeRows(courseId) {
      const chunkSize = 250;
      for (let offset = 0; ; offset += chunkSize) {
        const rows = await serial(() => db.all(gradebook, courseId, chunkSize, offset));
        for (const row of rows) yield plain(row);
        if (rows.length < chunkSize) break;
      }
    },
    close: () => serial(() => db.close())
  };
}

module.exports = { openSqlite };

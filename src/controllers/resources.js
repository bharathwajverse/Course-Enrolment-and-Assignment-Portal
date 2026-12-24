const { randomUUID } = require('node:crypto');
const { ok, required, fail } = require('../http');
const { creates, patches, courseQuery, empty } = require('../validation');
const { canAccess, checkAccess } = require('./access');

async function publicRows(store, resource, user) {
  const filters = resource === 'enrolments' || resource === 'submissions' ? { studentId: user.id } : {};
  const rows = await store.list(resource, user.role === 'student' ? filters : {});
  const result = [];
  for (const row of rows) {
    if (await canAccess(store, user, resource, row, 'read')) result.push(row);
  }
  return result;
}
async function withOwner(store, resource, fields, user) {
  const owner = { courses: ['facultyId', 'faculty'], enrolments: ['studentId', 'student'] }[resource];
  if (!owner) return fields;
  const [field, role] = owner;
  const id = fields[field] || (user.role === role ? user.id : undefined);
  if (!id) throw fail(400, field + ' is required');
  if (user.role !== 'admin' && id !== user.id) throw fail(403, 'You can only act for your own account');
  const account = await required(store, 'users', id);
  if (account.role !== role) throw fail(400, field + ' must reference a ' + role);
  return { ...fields, [field]: id };
}
function controller(store, resource) {
  return {
    list: async (req, res) => {
      if (resource === 'courses') {
        const query = courseQuery.parse(req.query);
        const { items, total } = await store.queryCourses(query);
        return ok(res, items, 200, { page: query.page, limit: query.limit, total });
      }
      empty.parse(req.query);
      ok(res, await publicRows(store, resource, req.user));
    },
    get: async (req, res) => {
      const row = await required(store, resource, req.params.id);
      await checkAccess(store, req.user, resource, row, 'read');
      ok(res, row);
    },
    create: async (req, res) => {
      const fields = await withOwner(store, resource, creates[resource].parse(req.body), req.user);
      const row = { ...fields, id: randomUUID() };
      await checkAccess(store, req.user, resource, row, 'write');
      ok(res, await store.create(resource, row), 201);
    },
    update: async (req, res) => {
      const patch = patches[resource].parse(req.body);
      const row = await required(store, resource, req.params.id);
      await checkAccess(store, req.user, resource, row, 'write');
      const updated = await store.update(resource, row.id, patch);
      if (!updated) throw fail(404, 'Record no longer exists');
      ok(res, updated);
    },
    delete: async (req, res) => {
      empty.parse(req.body || {});
      const row = await required(store, resource, req.params.id);
      await checkAccess(store, req.user, resource, row, 'write');
      await store.remove(resource, row.id);
      res.status(204).end();
    }
  };
}
module.exports = { controller, withOwner };

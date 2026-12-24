const { Router } = require('express');
const { id } = require('../validation');
const { allow } = require('../auth');
const { controller } = require('../controllers/resources');
const { everyone, writeRoles } = require('../controllers/access');

function resourceRouter(store, resource, options = {}) {
  const router = Router();
  const handlers = { ...controller(store, resource), ...options.handlers };
  router.param('id', (req, res, next, value) => { id.parse(value); next(); });
  const read = allow(...everyone);
  const write = allow(...writeRoles[resource]);
  const beforeWrite = options.beforeWrite || [];
  router.get('/', read, handlers.list);
  router.post('/', write, ...beforeWrite, handlers.create);
  router.get('/:id', read, handlers.get);
  router.patch('/:id', write, ...beforeWrite, handlers.update);
  router.delete('/:id', write, handlers.delete);
  return router;
}
module.exports = { resourceRouter };

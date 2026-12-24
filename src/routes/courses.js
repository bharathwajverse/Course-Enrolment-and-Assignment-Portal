const { resourceRouter } = require('./resource');
const { exportGradebook } = require('../controllers/gradebook');
const { allow } = require('../auth');
const { staff } = require('../controllers/access');
module.exports = (store, dir) => {
  const router = resourceRouter(store, 'courses');
  router.get('/:id/gradebook.csv', allow(...staff), exportGradebook(store, dir));
  return router;
};

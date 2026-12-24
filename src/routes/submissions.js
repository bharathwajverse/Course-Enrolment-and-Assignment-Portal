const multer = require('multer');
const { resourceRouter } = require('./resource');
const { fileController } = require('../controllers/files');
const { allow } = require('../auth');
const { everyone } = require('../controllers/access');
module.exports = (store, dir) => {
  const handlers = fileController(store, dir);
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { files: 1, fileSize: 5 * 1024 * 1024, fields: 2, fieldSize: 256, parts: 4 }
  }).single('file');
  const router = resourceRouter(store, 'submissions', { handlers, beforeWrite: [upload] });
  router.get('/:id/file', allow(...everyone), handlers.download);
  return router;
};

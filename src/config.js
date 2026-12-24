require('dotenv').config({ quiet: true });
const path = require('node:path');
const fs = require('node:fs/promises');

async function databaseConfig(env = process.env) {
  const dataDir = path.resolve(env.DATA_DIR || 'data');
  const driver = env.DB_DRIVER || 'sqlite';
  if (!['sqlite', 'mongodb'].includes(driver)) throw new Error('DB_DRIVER must be sqlite or mongodb');
  if (driver === 'mongodb' && !env.MONGODB_URI) throw new Error('Set MONGODB_URI for MongoDB');
  const sqlitePath = env.SQLITE_PATH || path.join(dataDir, 'portal.sqlite');
  if (driver === 'sqlite' && sqlitePath !== ':memory:') await fs.mkdir(path.dirname(path.resolve(sqlitePath)), { recursive: true });
  return { driver, dataDir, sqlitePath, mongoUri: env.MONGODB_URI, mongoDb: env.MONGODB_DB || 'lg4_course_portal' };
}
module.exports = { databaseConfig };

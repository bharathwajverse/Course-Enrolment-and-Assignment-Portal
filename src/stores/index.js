'use strict';
async function openStore({ driver = 'sqlite', sqlitePath, mongoUri, mongoDb }) {
  if (driver === 'sqlite') return require('./sqlite').openSqlite(sqlitePath);
  if (driver === 'mongodb') return require('./mongo').openMongo(mongoUri,mongoDb);
  throw new Error('Unknown database driver');
}
module.exports = { openStore };

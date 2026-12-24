'use strict';

require('dotenv').config({ quiet: true });
const { randomUUID } = require('node:crypto');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const { openStore } = require('../src/stores');
const { registerModels } = require('../src/models');
const { exercise } = require('./helpers/store-suite');
const { exercisePortal } = require('./helpers/http-suite');

const mongoUri = process.env.TEST_MONGODB_URI || process.env.MONGODB_URI;
const skipReason = mongoUri ? false : 'Set MONGODB_URI or TEST_MONGODB_URI to run MongoDB integration tests';

async function withMongoTarget(t, fn) {
  const mongoDb = 'lg4_t_' + randomUUID().slice(0, 8);
  t.after(async () => {
    const conn = await mongoose.createConnection(mongoUri, { dbName: mongoDb }).asPromise();
    await conn.dropDatabase();
    await conn.close();
  });
  return fn(mongoUri, mongoDb);
}

test('Mongoose schemas enforce required fields, enums, ranges and references', { skip: skipReason }, async t => {
  await withMongoTarget(t, async (uri, mongoDb) => {
    const conn = await mongoose.createConnection(uri, { dbName: mongoDb }).asPromise();
    t.after(() => conn.close());
    const models = registerModels(conn);
    await assert.rejects(
      models.users.create({ _id: randomUUID(), name: 'Bad', email: 'bad@test.com', passwordHash: 'x', role: 'superadmin' }),
      { name: 'ValidationError' }
    );
    await assert.rejects(
      models.courses.create({ _id: randomUUID(), title: 'Bad', facultyId: randomUUID(), department: 'CS', credits: 1.5, capacity: 10, startDate: '2030-01-01' }),
      { name: 'ValidationError' }
    );
    await assert.rejects(
      models.grades.create({ _id: randomUUID(), submissionId: randomUUID(), score: -5 }),
      { name: 'ValidationError' }
    );
  });
});

test('MongoDB repository maintains seat, score and reference invariants', { skip: skipReason }, async t => {
  await withMongoTarget(t, async (uri, mongoDb) => {
    const store = await openStore({ driver: 'mongodb', mongoUri: uri, mongoDb });
    t.after(() => store.close());
    await exercise(store);
  });
});

test('MongoDB HTTP workflow', { skip: skipReason }, async t => {
  await withMongoTarget(t, (uri, mongoDb) =>
    exercisePortal(t, { driver: 'mongodb', mongoUri: uri, mongoDb })
  );
});

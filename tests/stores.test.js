'use strict';

const { test } = require('node:test');
const { openStore } = require('../src/stores');
const { exercise } = require('./helpers/store-suite');

test('SQLite repository maintains seat, score and reference invariants', async t => {
  const store = await openStore({ driver: 'sqlite', sqlitePath: ':memory:' });
  t.after(() => store.close());
  await exercise(store);
});

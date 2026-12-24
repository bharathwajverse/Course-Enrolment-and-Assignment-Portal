'use strict';

const { test } = require('node:test');
const { exercisePortal } = require('./helpers/http-suite');

test('SQLite HTTP workflow', t => exercisePortal(t, { driver: 'sqlite', sqlitePath: ':memory:' }));

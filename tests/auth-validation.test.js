const test = require('node:test');
const assert = require('node:assert/strict');
const { registerSchema } = require('../src/validation');

test('student registration rejects a requested privileged role', () => {
  const result = registerSchema.safeParse({ name: 'Alex', email: 'alex@example.com', password: 'course-demo-2026', role: 'admin' });
  assert.equal(result.success, false);
});

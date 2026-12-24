const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { randomUUID } = require('node:crypto');
const { Router } = require('express');
const { z } = require('zod');
const { fail, ok } = require('./http');
const { roles, registerSchema, loginSchema } = require('./validation');

function profile({ id, name, email, role }) {
  return { id, name, email, role };
}
async function createUser(store, input) {
  const account = registerSchema.extend({ role: z.enum(roles) }).parse(input);
  const { password, ...fields } = account;
  if (await store.findUserByEmail(fields.email)) throw fail(409, 'Email already registered');
  const passwordHash = await bcrypt.hash(password, 10);
  return profile(await store.create('users', { ...fields, id: randomUUID(), passwordHash }));
}
function authRouter({ store, jwtSecret }) {
  const router = Router();
  router.post('/register', async (req, res) => {
    const body = registerSchema.parse(req.body);
    ok(res, await createUser(store, { ...body, role: 'student' }), 201);
  });
  router.post('/login', async (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    const user = await store.findUserByEmail(email);
    if (!user || !await bcrypt.compare(password, user.passwordHash)) throw fail(401, 'Invalid email or password');
    const token = jwt.sign({}, jwtSecret, { subject: user.id, expiresIn: '1h', algorithm: 'HS256', issuer: 'lg4-portal' });
    ok(res, { token, user: profile(user) });
  });
  return router;
}
function authenticate({ store, jwtSecret }) {
  return async (req, res, next) => {
    const match = /^Bearer ([^\s]+)$/i.exec(req.get('Authorization') || '');
    if (!match) throw fail(401, 'Sign in to continue');
    let payload;
    try {
      payload = jwt.verify(match[1], jwtSecret, { algorithms: ['HS256'], issuer: 'lg4-portal' });
    } catch {
      throw fail(401, 'Token is invalid or expired');
    }
    const user = await store.get('users', payload.sub);
    if (!user) throw fail(401, 'Account no longer exists');
    req.user = profile(user);
    next();
  };
}
function allow(...accepted) {
  return (req, res, next) => {
    if (!accepted.includes(req.user.role)) throw fail(403, 'Your role cannot perform this action');
    next();
  };
}
module.exports = { createUser, authRouter, authenticate, allow };

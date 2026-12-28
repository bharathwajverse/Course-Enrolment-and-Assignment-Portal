import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import { JWT_ISSUER } from '../utils/constants.js';
import { createHttpError, sendSuccess, toSafeUser } from '../utils/http.js';
import { loginSchema, registerSchema } from '../utils/validation.js';

const BCRYPT_ROUNDS = 10;
const DUMMY_HASH = '$2b$10$CwTycUXWue0Thq9StjUM0uJ8uP2C7qU1p4mF8aP6vA7wK4yL0B1eW';

export async function createAccount(input, role) {
  const exists = await User.exists({ email: input.email });
  if (exists) {
    throw createHttpError(409, 'Email is already registered');
  }
  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  try {
    const user = await User.create({
      name: input.name,
      email: input.email,
      passwordHash,
      role,
      status: 'active',
    });
    return toSafeUser(user);
  } catch (dbErr) {
    if (dbErr?.code === 11000) {
      dbErr.publicMessage = 'Email is already registered';
    }
    throw dbErr;
  }
}

export async function register(req, res, next) {
  try {
    const body = registerSchema.parse(req.body);
    const user = await createAccount(body, 'student');
    return sendSuccess(res, 201, user, 'Student account registered successfully');
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const body = loginSchema.parse(req.body);
    const user = await User.findOne({ email: body.email }).select('+passwordHash');
    const valid = await bcrypt.compare(body.password, user ? user.passwordHash : DUMMY_HASH);
    if (!user || !valid) {
      return next(createHttpError(401, 'Invalid email or password'));
    }
    if (user.status === 'suspended') {
      return next(createHttpError(403, 'Account is suspended'));
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      return next(createHttpError(500, 'Server misconfiguration: JWT_SECRET is not set'));
    }

    const token = jwt.sign(
      { role: user.role },
      secret,
      {
        subject: String(user._id),
        expiresIn: process.env.JWT_EXPIRES_IN || '1h',
        algorithm: 'HS256',
        issuer: JWT_ISSUER,
      }
    );

    return sendSuccess(res, 200, { token, user: toSafeUser(user) }, 'Login successful');
  } catch (err) {
    return next(err);
  }
}

export async function getMe(req, res, next) {
  try {
    const user = await User.findById(req.user.id).lean();
    if (!user) {
      return next(createHttpError(404, 'User not found'));
    }
    return sendSuccess(res, 200, toSafeUser(user), 'Profile retrieved');
  } catch (err) {
    return next(err);
  }
}

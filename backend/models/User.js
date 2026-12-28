import mongoose from 'mongoose';
import { ROLES, USER_STATUSES } from '../utils/constants.js';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ROLES, default: 'student', required: true },
    status: { type: String, enum: USER_STATUSES, default: 'active', required: true },
  },
  { timestamps: true }
);

export default mongoose.model('User', userSchema);

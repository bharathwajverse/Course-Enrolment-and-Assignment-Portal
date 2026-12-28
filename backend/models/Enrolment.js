import mongoose from 'mongoose';
import { ENROLMENT_STATUSES } from '../utils/constants.js';

const enrolmentSchema = new mongoose.Schema(
  {
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: { type: String, enum: ENROLMENT_STATUSES, default: 'active', required: true },
    enrolledAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

enrolmentSchema.index({ course: 1, student: 1 }, { unique: true });

export default mongoose.model('Enrolment', enrolmentSchema);

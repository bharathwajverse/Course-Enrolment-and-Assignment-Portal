import mongoose from 'mongoose';

const assignmentSchema = new mongoose.Schema(
  {
    course: { type: mongoose.Schema.Types.ObjectId, ref: 'Course', required: true, index: true },
    title: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    description: { type: String, default: '', trim: true, maxlength: 1000 },
    dueAt: { type: Date, required: true },
    maxScore: {
      type: Number,
      required: true,
      max: 10000,
      validate: { validator: (v) => Number.isFinite(v) && v > 0, message: 'maxScore must be positive' },
    },
  },
  { timestamps: true }
);

export default mongoose.model('Assignment', assignmentSchema);

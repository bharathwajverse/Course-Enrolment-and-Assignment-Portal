import mongoose from 'mongoose';

const gradeSchema = new mongoose.Schema(
  {
    submission: { type: mongoose.Schema.Types.ObjectId, ref: 'Submission', required: true, unique: true },
    score: { type: Number, required: true, min: 0, max: 10000 },
    feedback: { type: String, default: '', trim: true, maxlength: 2000 },
    gradedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    gradedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

export default mongoose.model('Grade', gradeSchema);

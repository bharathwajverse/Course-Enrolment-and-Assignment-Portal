import mongoose from 'mongoose';

const submissionSchema = new mongoose.Schema(
  {
    assignment: { type: mongoose.Schema.Types.ObjectId, ref: 'Assignment', required: true, index: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    fileKey: { type: String, required: true, unique: true },
    fileName: { type: String, required: true, trim: true, minlength: 1, maxlength: 160 },
    fileSize: { type: Number, required: true, min: 1 },
    mimeType: { type: String, default: 'application/octet-stream' },
    submittedAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

submissionSchema.index({ assignment: 1, student: 1 }, { unique: true });

export default mongoose.model('Submission', submissionSchema);

import mongoose from 'mongoose';

const courseSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    faculty: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    department: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    description: { type: String, default: '', trim: true, maxlength: 1000 },
    credits: {
      type: Number,
      required: true,
      min: 1,
      max: 40,
      validate: { validator: Number.isInteger, message: 'credits must be an integer' },
    },
    capacity: {
      type: Number,
      required: true,
      min: 1,
      max: 100000,
      validate: { validator: Number.isInteger, message: 'capacity must be an integer' },
    },
    startDate: { type: Date, required: true },
  },
  { timestamps: true }
);

courseSchema.index({ department: 1, startDate: 1 });

export default mongoose.model('Course', courseSchema);

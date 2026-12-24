'use strict';

const { Schema } = require('mongoose');

const submissionSchema = new Schema({
  _id: { type: String, required: true },
  assignmentId: { type: String, ref: 'Assignment', required: true },
  studentId: { type: String, ref: 'User', required: true, index: true },
  fileKey: { type: String, required: true, unique: true },
  fileName: { type: String, required: true, trim: true, minlength: 1, maxlength: 160 },
  submittedAt: { type: String, required: true }
}, { versionKey: false });

submissionSchema.index({ assignmentId: 1, studentId: 1 }, { unique: true });

module.exports = { submissionSchema };

'use strict';

const { Schema } = require('mongoose');

const enrolmentSchema = new Schema({
  _id: { type: String, required: true },
  courseId: { type: String, ref: 'Course', required: true },
  studentId: { type: String, ref: 'User', required: true, index: true },
  status: { type: String, required: true, enum: ['active', 'withdrawn'], default: 'active' }
}, { versionKey: false });

enrolmentSchema.index({ courseId: 1, studentId: 1 }, { unique: true });

module.exports = { enrolmentSchema };

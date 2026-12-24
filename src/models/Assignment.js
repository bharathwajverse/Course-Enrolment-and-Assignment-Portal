'use strict';

const { Schema } = require('mongoose');

const assignmentSchema = new Schema({
  _id: { type: String, required: true },
  courseId: { type: String, ref: 'Course', required: true, index: true },
  title: { type: String, required: true, trim: true, minlength: 1, maxlength: 120 },
  dueAt: { type: String, required: true },
  maxScore: {
    type: Number, required: true, max: 10000,
    validate: { validator: v => Number.isFinite(v) && v > 0, message: 'maxScore must be positive' }
  }
}, { versionKey: false });

module.exports = { assignmentSchema };

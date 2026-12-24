'use strict';

const { Schema } = require('mongoose');

const gradeSchema = new Schema({
  _id: { type: String, required: true },
  submissionId: { type: String, ref: 'Submission', required: true, unique: true },
  score: { type: Number, required: true, min: 0, max: 10000 },
  feedback: { type: String, default: '', trim: true, maxlength: 2000 }
}, { versionKey: false });

module.exports = { gradeSchema };

'use strict';

const { Schema } = require('mongoose');

const courseSchema = new Schema({
  _id: { type: String, required: true },
  title: { type: String, required: true, trim: true, minlength: 1, maxlength: 120 },
  facultyId: { type: String, ref: 'User', required: true, index: true },
  department: { type: String, required: true, trim: true, minlength: 1, maxlength: 120 },
  credits: {
    type: Number, required: true, min: 1, max: 40,
    validate: { validator: Number.isInteger, message: 'credits must be an integer' }
  },
  capacity: {
    type: Number, required: true, min: 1, max: 100000,
    validate: { validator: Number.isInteger, message: 'capacity must be an integer' }
  },
  startDate: { type: String, required: true }
}, { versionKey: false });

module.exports = { courseSchema };

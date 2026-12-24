'use strict';

const { Schema } = require('mongoose');

const userSchema = new Schema({
  _id: { type: String, required: true },
  name: { type: String, required: true, trim: true, minlength: 1, maxlength: 120 },
  email: { type: String, required: true, unique: true, trim: true, lowercase: true, maxlength: 254 },
  passwordHash: { type: String, required: true },
  role: { type: String, required: true, enum: ['admin', 'faculty', 'student'] }
}, { versionKey: false });

module.exports = { userSchema };

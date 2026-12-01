const mongoose = require('mongoose');

const UserSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, trim: true },
    password: { type: String, required: true },
    fullName: { type: String, default: '' },
    phone: { type: String, default: '' },
    role: { type: String, enum: ['admin', 'driver', 'staff'], default: 'driver' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('User', UserSchema);

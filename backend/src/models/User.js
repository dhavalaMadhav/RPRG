import mongoose from 'mongoose';
import { ROLES } from '../constants/index.js';

const userSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true, maxlength: 160 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 200 },
    normalizedEmail: { type: String, required: true, trim: true, lowercase: true },
    mobile: { type: String, trim: true, maxlength: 24, default: '' },
    role: { type: String, enum: Object.values(ROLES), required: true, default: ROLES.VIEWER },
    dataScope: { type: String, enum: ['FIRM_WIDE', 'ASSIGNED'], default: 'FIRM_WIDE' },
    branchCode: { type: String, trim: true, default: 'HYD-HQ' },
    avatarUrl: { type: String, default: '' },

    passwordHash: { type: String, required: true },
    mustChangePassword: { type: Boolean, default: false },
    passwordChangedAt: { type: Date, default: null },

    isActive: { type: Boolean, default: true },
    isActivated: { type: Boolean, default: true },
    mfaEnrolled: { type: Boolean, default: false },

    failedLoginAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
    lastLoginAt: { type: Date, default: null },
    lastLoginIp: { type: String, default: '' },

    preferences: {
      theme: { type: String, enum: ['light', 'dark', 'system'], default: 'light' },
      dateFormat: { type: String, default: 'DD MMM YYYY' },
      defaultReportLanguage: { type: String, enum: ['en', 'te', 'hi'], default: 'en' },
      recordsPerPage: { type: Number, default: 20 },
      notificationsEnabled: { type: Boolean, default: true },
    },

    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    collection: 'users',
  }
);

userSchema.index({ normalizedEmail: 1 }, { unique: true });
userSchema.index({ role: 1, isActive: 1 });

export const User = mongoose.model('User', userSchema);

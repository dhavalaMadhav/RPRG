import mongoose from 'mongoose';
import { ROLES } from '../constants/index.js';

const roleSchema = new mongoose.Schema(
  {
    name: { type: String, enum: Object.values(ROLES), required: true, unique: true },
    displayName: { type: String, required: true },
    description: { type: String, default: '' },
    permissions: [{ type: String }],
    isSystem: { type: Boolean, default: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    collection: 'roles',
  }
);

export const Role = mongoose.model('Role', roleSchema);

import mongoose from 'mongoose';
import { MASTER_CATEGORIES } from '../constants/index.js';

const masterDataSchema = new mongoose.Schema(
  {
    category: { type: String, enum: Object.values(MASTER_CATEGORIES), required: true },
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 64 },
    label: { type: String, required: true, trim: true, maxlength: 160 },
    description: { type: String, trim: true, default: '' },
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'MasterData', default: null },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    collection: 'masterData',
  }
);

masterDataSchema.index({ category: 1, code: 1 }, { unique: true });
masterDataSchema.index({ category: 1, isActive: 1, sortOrder: 1 });

export const MasterData = mongoose.model('MasterData', masterDataSchema);

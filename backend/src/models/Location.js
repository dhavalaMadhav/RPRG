import mongoose from 'mongoose';
import { LOCATION_LEVELS } from '../constants/index.js';

const locationSchema = new mongoose.Schema(
  {
    level: { type: String, enum: Object.values(LOCATION_LEVELS), required: true },
    name: { type: String, required: true, trim: true, maxlength: 160 },
    normalizedName: { type: String, required: true, trim: true },
    code: { type: String, trim: true, default: '' },
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Location', default: null },
    stateId: { type: mongoose.Schema.Types.ObjectId, ref: 'Location', default: null },
    districtId: { type: mongoose.Schema.Types.ObjectId, ref: 'Location', default: null },
    mandalId: { type: mongoose.Schema.Types.ObjectId, ref: 'Location', default: null },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
    isSampleDataset: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    collection: 'locations',
  }
);

locationSchema.index({ level: 1, parentId: 1, normalizedName: 1 }, { unique: true });
locationSchema.index({ level: 1, isActive: 1, sortOrder: 1 });

export const Location = mongoose.model('Location', locationSchema);

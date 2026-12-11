import mongoose from 'mongoose';
import { PARTY_TYPES } from '../constants/index.js';

const addressSchema = new mongoose.Schema(
  {
    line1: { type: String, trim: true, default: '' },
    line2: { type: String, trim: true, default: '' },
    villageOrCity: { type: String, trim: true, default: '' },
    district: { type: String, trim: true, default: '' },
    state: { type: String, trim: true, default: '' },
    postalCode: { type: String, trim: true, default: '' },
    country: { type: String, trim: true, default: 'India' },
  },
  { _id: false }
);

const partySchema = new mongoose.Schema(
  {
    partyType: {
      type: String,
      enum: Object.values(PARTY_TYPES),
      default: PARTY_TYPES.INDIVIDUAL,
    },
    name: { type: String, required: true, trim: true, maxlength: 200 },
    normalizedName: { type: String, required: true, trim: true },
    phoneticName: { type: String, trim: true, default: '' },
    mobile: { type: String, trim: true, default: '' },
    normalizedMobile: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    address: { type: addressSchema, default: () => ({}) },
    fullAddressText: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    collection: 'parties',
  }
);

partySchema.index({ normalizedName: 1 });
partySchema.index({ phoneticName: 1 });
partySchema.index({ normalizedMobile: 1 });
partySchema.index({ deletedAt: 1 });

export const Party = mongoose.model('Party', partySchema);

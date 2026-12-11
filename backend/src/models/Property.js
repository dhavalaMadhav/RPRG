import mongoose from 'mongoose';
import {
  EXTENT_UNIT_VALUES,
  INFORMATION_STATUS,
  INFORMATION_STATUS_VALUES,
  TRANSACTION_TYPE_VALUES,
  VALUATION_BASIS,
} from '../constants/index.js';

const parcelSchema = new mongoose.Schema(
  {
    propertyDetails: { type: String, trim: true, default: '' },
    extent: { type: mongoose.Schema.Types.Decimal128, default: null },
    extentUnit: { type: String, enum: EXTENT_UNIT_VALUES, default: 'ACRES' },
    surveyNumber: { type: String, trim: true, default: '' },
    normalizedSurveyNumber: { type: String, trim: true, default: '' },
    stateId: { type: mongoose.Schema.Types.ObjectId, ref: 'Location', default: null },
    stateName: { type: String, trim: true, default: '' },
    districtId: { type: mongoose.Schema.Types.ObjectId, ref: 'Location', default: null },
    districtName: { type: String, trim: true, default: '' },
    mandalId: { type: mongoose.Schema.Types.ObjectId, ref: 'Location', default: null },
    mandalName: { type: String, trim: true, default: '' },
    villageId: { type: mongoose.Schema.Types.ObjectId, ref: 'Location', default: null },
    villageName: { type: String, trim: true, default: '' },
  },
  { _id: true }
);

const agreementEntrySchema = new mongoose.Schema(
  {
    agreementDescription: { type: String, trim: true, default: '' },
    otherPartyName: { type: String, trim: true, default: '' },
    agreementDate: { type: Date, default: null },
    referenceNumber: { type: String, trim: true, default: '' },
    remarks: { type: String, trim: true, default: '' },
    documentId: { type: mongoose.Schema.Types.ObjectId, ref: 'DocumentRecord', default: null },
  },
  { _id: true }
);

const courtCaseEntrySchema = new mongoose.Schema(
  {
    caseNumber: { type: String, trim: true, default: '' },
    courtName: { type: String, trim: true, default: '' },
    caseDescription: { type: String, trim: true, default: '' },
    recordedCaseStatus: { type: String, trim: true, default: '' },
    relevantDate: { type: Date, default: null },
    remarks: { type: String, trim: true, default: '' },
    documentId: { type: mongoose.Schema.Types.ObjectId, ref: 'DocumentRecord', default: null },
  },
  { _id: true }
);

const valuationEntrySchema = new mongoose.Schema(
  {
    amount: { type: mongoose.Schema.Types.Decimal128, default: null },
    currency: { type: String, default: 'INR' },
    basis: {
      type: String,
      enum: Object.values(VALUATION_BASIS),
      default: VALUATION_BASIS.NOT_CONFIRMED,
    },
    unit: { type: String, enum: [...EXTENT_UNIT_VALUES, ''], default: '' },
    valuationDate: { type: Date, default: null },
    sourceRemarks: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const geoPointSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['Point'],
      required: true,
    },
    coordinates: {
      type: [Number],
      required: true,
      validate: {
        validator(coords) {
          if (!coords || coords.length !== 2) return false;
          const [lng, lat] = coords;
          return lng >= -180 && lng <= 180 && lat >= -90 && lat <= 90 && !(lng === 0 && lat === 0);
        },
        message: 'Coordinates must be valid [longitude, latitude] and not [0, 0].',
      },
    },
    confirmedAt: { type: Date, default: null },
    confirmedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { _id: false }
);

const propertySchema = new mongoose.Schema(
  {
    propertyNumber: { type: String, required: true, trim: true },
    propertyDate: { type: Date, default: () => new Date() },
    description: { type: String, trim: true, default: '' },
    propertyTypeId: { type: mongoose.Schema.Types.ObjectId, ref: 'MasterData', default: null },
    propertyTypeLabel: { type: String, trim: true, default: '' },

    owners: [
      {
        partyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', required: true },
        ownershipShare: { type: String, trim: true, default: '' }, // Explicit additional field
      },
    ],
    ownerSearchNames: [{ type: String }],
    ownerSearchMobiles: [{ type: String }],

    referencePartyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', default: null },
    referenceSearchName: { type: String, default: '' },

    parcels: { type: [parcelSchema], default: [] },

    titleDetails: { type: String, trim: true, default: '' },

    transactionType: {
      type: String,
      enum: [...TRANSACTION_TYPE_VALUES, ''],
      default: '',
    },
    transactionOtherDetails: { type: String, trim: true, default: '' },

    landUseId: { type: mongoose.Schema.Types.ObjectId, ref: 'MasterData', default: null },
    landUseLabel: { type: String, trim: true, default: '' },
    landUseNotes: { type: String, trim: true, default: '' },

    thirdPartyAgreements: {
      status: {
        type: String,
        enum: INFORMATION_STATUS_VALUES,
        default: INFORMATION_STATUS.NOT_PROVIDED,
      },
      entries: { type: [agreementEntrySchema], default: [] },
    },

    courtCases: {
      status: {
        type: String,
        enum: INFORMATION_STATUS_VALUES,
        default: INFORMATION_STATUS.NOT_PROVIDED,
      },
      entries: { type: [courtCaseEntrySchema], default: [] },
    },

    valuations: {
      ownerRate: { type: valuationEntrySchema, default: () => ({}) },
      cardValue: { type: valuationEntrySchema, default: () => ({}) },
      marketValue: { type: valuationEntrySchema, default: () => ({}) },
    },

    otherIssuesStatus: {
      type: String,
      enum: INFORMATION_STATUS_VALUES,
      default: INFORMATION_STATUS.NOT_PROVIDED,
    },
    otherIssues: { type: String, trim: true, default: '' },
    generalNotes: { type: String, trim: true, default: '' },
    landmark: { type: String, trim: true, default: '' },

    // GeoJSON Point: only set when coordinates are actually confirmed; never store [0, 0]
    location: { type: geoPointSchema, default: undefined },

    recordStatus: { type: String, enum: ['DRAFT', 'ACTIVE'], default: 'ACTIVE' },
    duplicateOverrideReason: { type: String, trim: true, default: '' },

    version: { type: Number, required: true, default: 1 },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    deletionReason: { type: String, default: null },
  },
  {
    timestamps: true,
    collection: 'properties',
  }
);

propertySchema.index({ propertyNumber: 1 }, { unique: true });
propertySchema.index({ deletedAt: 1, updatedAt: -1 });
propertySchema.index({ 'parcels.normalizedSurveyNumber': 1, 'parcels.villageId': 1 });
propertySchema.index({ 'parcels.stateId': 1, 'parcels.districtId': 1, 'parcels.mandalId': 1, 'parcels.villageId': 1 });
propertySchema.index({ ownerSearchNames: 1 });
propertySchema.index({ ownerSearchMobiles: 1 });
propertySchema.index({ location: '2dsphere' }, { sparse: true });

export const Property = mongoose.model('Property', propertySchema);

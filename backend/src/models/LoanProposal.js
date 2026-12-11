import mongoose from 'mongoose';
import {
  APPLICABILITY,
  APPLICABILITY_VALUES,
  INFORMATION_STATUS,
  INFORMATION_STATUS_VALUES,
  PARTY_ROLE_VALUES,
  YEAR_CLASSIFICATION,
} from '../constants/index.js';

const encryptedValueSchema = new mongoose.Schema(
  {
    ciphertext: { type: String },
    iv: { type: String },
    authTag: { type: String },
    encryptedDataKey: { type: String },
    keyVersion: { type: String },
  },
  { _id: false }
);

const kycRecordSchema = new mongoose.Schema(
  {
    partyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', default: null },
    partyRole: { type: String, enum: PARTY_ROLE_VALUES, required: true },
    partyLabel: { type: String, trim: true, default: '' },
    panStatus: {
      type: String,
      enum: INFORMATION_STATUS_VALUES,
      default: INFORMATION_STATUS.NOT_PROVIDED,
    },
    panApplicability: {
      type: String,
      enum: APPLICABILITY_VALUES,
      default: APPLICABILITY.APPLICABLE,
    },
    panMasked: { type: String, default: '' },
    panBlindIndex: { type: String, default: null },
    panEncrypted: { type: encryptedValueSchema, default: null },
    panDocumentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'DocumentRecord' }],
    panRemarks: { type: String, trim: true, default: '' },

    aadhaarStatus: {
      type: String,
      enum: INFORMATION_STATUS_VALUES,
      default: INFORMATION_STATUS.NOT_PROVIDED,
    },
    aadhaarApplicability: {
      type: String,
      enum: APPLICABILITY_VALUES,
      default: APPLICABILITY.NOT_CONFIRMED,
    },
    aadhaarMasked: { type: String, default: '' },
    aadhaarEncrypted: { type: encryptedValueSchema, default: null },
    aadhaarDocumentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'DocumentRecord' }],
    aadhaarRemarks: { type: String, trim: true, default: '' },
  },
  { _id: true }
);

const itrRecordSchema = new mongoose.Schema(
  {
    partyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', default: null },
    partyRole: { type: String, enum: PARTY_ROLE_VALUES, required: true },
    partyLabel: { type: String, trim: true, default: '' },
    yearLabel: { type: String, required: true, trim: true }, // e.g. '2026-27'
    yearClassification: {
      type: String,
      enum: Object.values(YEAR_CLASSIFICATION),
      default: YEAR_CLASSIFICATION.NOT_CONFIRMED,
    },
    status: {
      type: String,
      enum: INFORMATION_STATUS_VALUES,
      default: INFORMATION_STATUS.NOT_PROVIDED,
    },
    applicability: {
      type: String,
      enum: APPLICABILITY_VALUES,
      default: APPLICABILITY.APPLICABLE,
    },
    documentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'DocumentRecord' }],
    remarks: { type: String, trim: true, default: '' },
  },
  { _id: true }
);

const gstRecordSchema = new mongoose.Schema(
  {
    applicability: {
      type: String,
      enum: APPLICABILITY_VALUES,
      default: APPLICABILITY.NOT_CONFIRMED,
    },
    registrationStatus: {
      type: String,
      enum: INFORMATION_STATUS_VALUES,
      default: INFORMATION_STATUS.NOT_PROVIDED,
    },
    gstin: { type: String, trim: true, uppercase: true, default: '' },
    registeredBusinessName: { type: String, trim: true, default: '' },
    documentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'DocumentRecord' }],
    remarks: { type: String, trim: true, default: '' },
  },
  { _id: true }
);

const existingLoanSchema = new mongoose.Schema(
  {
    loanCategory: {
      type: String,
      enum: ['EXISTING_OBLIGATION', 'PROPOSED_FACILITY'],
      default: 'EXISTING_OBLIGATION',
    },
    loanNature: { type: String, trim: true, default: '' },
    loanAmount: { type: mongoose.Schema.Types.Decimal128, default: null },
    emi: { type: mongoose.Schema.Types.Decimal128, default: null },
    emiStatus: {
      type: String,
      enum: ['KNOWN', 'TO_BE_CONFIRMED_BY_LENDER', 'NOT_APPLICABLE'],
      default: 'TO_BE_CONFIRMED_BY_LENDER',
    },
    bankId: { type: mongoose.Schema.Types.ObjectId, ref: 'MasterData', default: null },
    bankName: { type: String, trim: true, default: '' },
    remarks: { type: String, trim: true, default: '' },
  },
  { _id: true }
);

const checklistItemSchema = new mongoose.Schema(
  {
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'MasterData', default: null },
    categoryLabel: { type: String, trim: true, required: true },
    applicableTo: { type: String, trim: true, default: '' },
    status: {
      type: String,
      enum: INFORMATION_STATUS_VALUES,
      default: INFORMATION_STATUS.NOT_PROVIDED,
    },
    applicability: {
      type: String,
      enum: APPLICABILITY_VALUES,
      default: APPLICABILITY.APPLICABLE,
    },
    documentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'DocumentRecord' }],
    dateReceived: { type: Date, default: null },
    remarks: { type: String, trim: true, default: '' },
  },
  { _id: true }
);

const loanProposalSchema = new mongoose.Schema(
  {
    proposalNumber: { type: String, required: true, trim: true },
    proposalDate: { type: Date, default: () => new Date() },

    borrowerPartyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', default: null },
    borrowerSearchName: { type: String, default: '' },
    borrowerPhoneticName: { type: String, default: '' },
    borrowerSearchMobile: { type: String, default: '' },

    referencePartyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', default: null },
    referenceSearchName: { type: String, default: '' },

    borrowerTypeId: { type: mongoose.Schema.Types.ObjectId, ref: 'MasterData', default: null },
    borrowerTypeLabel: { type: String, trim: true, default: '' },

    parties: [
      {
        partyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Party', required: true },
        role: { type: String, enum: PARTY_ROLE_VALUES, required: true },
      },
    ],

    kycRecords: { type: [kycRecordSchema], default: [] },
    itrRecords: { type: [itrRecordSchema], default: [] },
    gstRecords: { type: [gstRecordSchema], default: [] },

    loanTypeId: { type: mongoose.Schema.Types.ObjectId, ref: 'MasterData', default: null },
    loanTypeLabel: { type: String, trim: true, default: '' },
    requestedLoanAmount: { type: mongoose.Schema.Types.Decimal128, default: null },
    bankId: { type: mongoose.Schema.Types.ObjectId, ref: 'MasterData', default: null },
    bankName: { type: String, trim: true, default: '' },

    existingLoans: { type: [existingLoanSchema], default: [] },

    promoterBorrowerDetails: { type: String, trim: true, default: '' },
    natureOfLoanNarrative: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },

    documentChecklist: { type: [checklistItemSchema], default: [] },

    statusId: { type: mongoose.Schema.Types.ObjectId, ref: 'MasterData', default: null },
    status: { type: String, trim: true, default: 'Draft' },
    recordStatus: { type: String, enum: ['DRAFT', 'ACTIVE'], default: 'ACTIVE' },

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
    collection: 'loanProposals',
  }
);

loanProposalSchema.index({ proposalNumber: 1 }, { unique: true });
loanProposalSchema.index({ deletedAt: 1, status: 1, createdAt: -1 });
loanProposalSchema.index({ deletedAt: 1, updatedAt: -1 });
loanProposalSchema.index({ borrowerSearchName: 1 });
loanProposalSchema.index({ borrowerPhoneticName: 1 });
loanProposalSchema.index({ borrowerSearchMobile: 1 });
loanProposalSchema.index({ 'kycRecords.panBlindIndex': 1 }, { sparse: true });

export const LoanProposal = mongoose.model('LoanProposal', loanProposalSchema);

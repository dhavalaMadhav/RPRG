import mongoose from 'mongoose';

const proposalPropertySchema = new mongoose.Schema(
  {
    proposalId: { type: mongoose.Schema.Types.ObjectId, ref: 'LoanProposal', required: true },
    propertyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Property', required: true },
    linkedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    linkedAt: { type: Date, default: () => new Date() },
    remarks: { type: String, trim: true, default: '' },
    deletedAt: { type: Date, default: null },
    deletedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    collection: 'proposalProperties',
  }
);

// Partial unique index preventing duplicate active links while allowing re-linking after soft unlink
proposalPropertySchema.index(
  { proposalId: 1, propertyId: 1 },
  { unique: true, partialFilterExpression: { deletedAt: null } }
);
proposalPropertySchema.index({ propertyId: 1, deletedAt: 1 });

export const ProposalProperty = mongoose.model('ProposalProperty', proposalPropertySchema);

import mongoose from 'mongoose';

const numberSequenceSchema = new mongoose.Schema(
  {
    prefix: { type: String, required: true }, // e.g. 'RPRG/LP', 'RPRG/PD', 'RPRG/RPT'
    year: { type: Number, required: true },
    seq: { type: Number, required: true, default: 0 },
  },
  {
    timestamps: true,
    collection: 'numberSequences',
  }
);

numberSequenceSchema.index({ prefix: 1, year: 1 }, { unique: true });

export const NumberSequence = mongoose.model('NumberSequence', numberSequenceSchema);

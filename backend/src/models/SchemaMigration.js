import mongoose from 'mongoose';

const schemaMigrationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true },
    appliedAt: { type: Date, default: () => new Date() },
  },
  {
    timestamps: false,
    collection: 'schemaMigrations',
  }
);

export const SchemaMigration = mongoose.model('SchemaMigration', schemaMigrationSchema);

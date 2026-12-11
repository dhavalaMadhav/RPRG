import mongoose from 'mongoose';

const reportTemplateSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, unique: true, trim: true }, // e.g. PROV_PROPERTY_FORM, RPT-01
    officialCode: { type: String, trim: true, default: '' }, // To be mapped once RPRG confirms RPT-01..09
    isProvisional: { type: Boolean, default: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    targetResourceType: { type: String, enum: ['PROPOSAL', 'PROPERTY', 'BOTH'], required: true },
    orientation: { type: String, enum: ['portrait', 'landscape'], default: 'portrait' },
    supportedFormats: [{ type: String, enum: ['PDF', 'DOCX'] }],
    supportedLanguages: [{ type: String, enum: ['en', 'te', 'hi'] }],
    templateVersion: { type: Number, default: 1 },
    isActive: { type: Boolean, default: true },
  },
  {
    timestamps: true,
    collection: 'reportTemplates',
  }
);

export const ReportTemplate = mongoose.model('ReportTemplate', reportTemplateSchema);

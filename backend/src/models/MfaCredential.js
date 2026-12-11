import mongoose from 'mongoose';

const encryptedPayloadSchema = new mongoose.Schema(
  {
    ciphertext: { type: String, required: true },
    iv: { type: String, required: true },
    authTag: { type: String, required: true },
    encryptedDataKey: { type: String },
    keyVersion: { type: String, default: 'v1' },
  },
  { _id: false }
);

const mfaCredentialSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    encryptedSecret: { type: encryptedPayloadSchema, required: true },
    isVerified: { type: Boolean, default: false },
    enrolledAt: { type: Date, default: null },
    lastUsedTotpCodeHash: { type: String, default: null },
    lastUsedTotpAt: { type: Date, default: null },
    recoveryCodes: [
      {
        codeHash: { type: String, required: true },
        usedAt: { type: Date, default: null },
      },
    ],
    failedAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: 'mfaCredentials',
  }
);

export const MfaCredential = mongoose.model('MfaCredential', mfaCredentialSchema);

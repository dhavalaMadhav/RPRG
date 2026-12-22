export const ROLES = {
  SUPER_ADMIN: 'SUPER_ADMIN',
  EDITOR: 'EDITOR',
  VIEWER: 'VIEWER',
};

export const PERMISSIONS = {
  PROPOSALS_READ: 'proposals.read',
  PROPOSALS_CREATE: 'proposals.create',
  PROPOSALS_UPDATE: 'proposals.update',
  PROPOSALS_ARCHIVE: 'proposals.archive',
  PROPOSALS_RESTORE: 'proposals.restore',

  PROPERTIES_READ: 'properties.read',
  PROPERTIES_CREATE: 'properties.create',
  PROPERTIES_UPDATE: 'properties.update',
  PROPERTIES_ARCHIVE: 'properties.archive',
  PROPERTIES_RESTORE: 'properties.restore',
  PROPERTIES_LINK: 'properties.link',

  DOCUMENTS_READ: 'documents.read',
  DOCUMENTS_UPLOAD: 'documents.upload',
  DOCUMENTS_ARCHIVE: 'documents.archive',

  MEDIA_READ: 'media.read',
  MEDIA_UPLOAD: 'media.upload',
  MEDIA_ARCHIVE: 'media.archive',

  REPORTS_READ: 'reports.read',
  REPORTS_GENERATE: 'reports.generate',
  REPORTS_DOWNLOAD: 'reports.download',
  REPORTS_EXPORT: 'reports.export',

  USERS_READ: 'users.read',
  USERS_CREATE: 'users.create',
  USERS_UPDATE: 'users.update',
  USERS_DEACTIVATE: 'users.deactivate',

  MASTERS_READ: 'masters.read',
  MASTERS_MANAGE: 'masters.manage',

  AUDIT_READ: 'audit.read',
  VERSIONS_READ: 'versions.read',

  KYC_READ_MASKED: 'kyc.read_masked',
  KYC_REVEAL: 'kyc.reveal',
  KYC_SEARCH_PAN: 'kyc.search_pan',

  SETTINGS_MANAGE: 'settings.manage',
};

export const INFORMATION_STATUS_OPTIONS = [
  { value: 'YES', label: 'Yes' },
  { value: 'NO', label: 'No' },
  { value: 'NOT_PROVIDED', label: 'Not provided' },
  { value: 'PENDING', label: 'Pending' },
];

export const APPLICABILITY_OPTIONS = [
  { value: 'APPLICABLE', label: 'Applicable' },
  { value: 'NOT_APPLICABLE', label: 'Not applicable' },
  { value: 'NOT_CONFIRMED', label: 'Not confirmed' },
];

export const EXTENT_UNIT_OPTIONS = [
  { value: 'ACRES', label: 'Acres' },
  { value: 'GUNTAS', label: 'Guntas' },
  { value: 'CENTS', label: 'Cents' },
  { value: 'SQ_YARDS', label: 'Sq. Yards' },
];

export const TRANSACTION_TYPE_OPTIONS = [
  { value: 'SALE', label: 'Sale' },
  { value: 'DEVELOPMENT', label: 'Development' },
  { value: 'OTHERS', label: 'Others' },
];

export const YEAR_CLASSIFICATION_OPTIONS = [
  { value: 'NOT_CONFIRMED', label: 'Not confirmed' },
  { value: 'FINANCIAL_YEAR', label: 'Financial Year (FY)' },
  { value: 'ASSESSMENT_YEAR', label: 'Assessment Year (AY)' },
];

export const VALUATION_BASIS_OPTIONS = [
  { value: 'NOT_CONFIRMED', label: 'Basis not confirmed' },
  { value: 'TOTAL', label: 'Total amount' },
  { value: 'RATE_PER_UNIT', label: 'Rate per unit' },
];

export const DEFAULT_ITR_YEARS = ['2026-27', '2025-26', '2024-25'];

export const VOICE_SUPPORTED_LANGUAGES = [
  { code: 'en-IN', shortCode: 'en', label: 'English' },
  { code: 'hi-IN', shortCode: 'hi', label: 'Hindi' },
  { code: 'te-IN', shortCode: 'te', label: 'Telugu' },
  { code: 'ta-IN', shortCode: 'ta', label: 'Tamil' },
  { code: 'kn-IN', shortCode: 'kn', label: 'Kannada' },
  { code: 'ml-IN', shortCode: 'ml', label: 'Malayalam' },
  { code: 'mr-IN', shortCode: 'mr', label: 'Marathi' },
];

export const VOICE_NOTE_CATEGORIES = [
  'Key observations',
  'Legal findings',
  'Property-related details',
  'Important clauses',
  'Identified discrepancies',
  'Missing documents',
  'Pending verifications',
  'Risks and concerns',
  'Recommendations',
  'Follow-up actions',
  'Final remarks',
];

export const VOICE_STUDIO_VOICES = [
  { id: 'Kore', label: 'Kore (Clear / Firm)', gender: 'FEMALE', styleHint: 'Professional' },
  { id: 'Aoede', label: 'Aoede (Composed)', gender: 'FEMALE', styleHint: 'Neutral' },
  { id: 'Despina', label: 'Despina (Smooth)', gender: 'FEMALE', styleHint: 'Conversational' },
  { id: 'Charon', label: 'Charon (Informative)', gender: 'MALE', styleHint: 'Professional' },
  { id: 'Orus', label: 'Orus (Authoritative)', gender: 'MALE', styleHint: 'Professional' },
  { id: 'Iapetus', label: 'Iapetus (Measured)', gender: 'MALE', styleHint: 'Neutral' },
  { id: 'Puck', label: 'Puck (Clear / Approachable)', gender: 'MALE', styleHint: 'Conversational' },
];

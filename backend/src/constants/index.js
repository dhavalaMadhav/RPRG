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

export const ALL_PERMISSIONS = Object.values(PERMISSIONS);

// Provisional role-permission mapping; configurable via roles collection in MongoDB
export const DEFAULT_ROLE_PERMISSIONS = {
  [ROLES.SUPER_ADMIN]: ALL_PERMISSIONS.filter(
    // Super Admin does not automatically receive kyc.reveal unless explicitly granted/configured
    (p) => p !== PERMISSIONS.KYC_REVEAL
  ),
  [ROLES.EDITOR]: [
    PERMISSIONS.PROPOSALS_READ,
    PERMISSIONS.PROPOSALS_CREATE,
    PERMISSIONS.PROPOSALS_UPDATE,
    PERMISSIONS.PROPERTIES_READ,
    PERMISSIONS.PROPERTIES_CREATE,
    PERMISSIONS.PROPERTIES_UPDATE,
    PERMISSIONS.PROPERTIES_LINK,
    PERMISSIONS.DOCUMENTS_READ,
    PERMISSIONS.DOCUMENTS_UPLOAD,
    PERMISSIONS.MEDIA_READ,
    PERMISSIONS.MEDIA_UPLOAD,
    PERMISSIONS.REPORTS_READ,
    PERMISSIONS.REPORTS_GENERATE,
    PERMISSIONS.REPORTS_DOWNLOAD,
    PERMISSIONS.MASTERS_READ,
    PERMISSIONS.VERSIONS_READ,
    PERMISSIONS.KYC_READ_MASKED,
    PERMISSIONS.KYC_SEARCH_PAN,
  ],
  [ROLES.VIEWER]: [
    PERMISSIONS.PROPOSALS_READ,
    PERMISSIONS.PROPERTIES_READ,
    PERMISSIONS.DOCUMENTS_READ,
    PERMISSIONS.MEDIA_READ,
    PERMISSIONS.REPORTS_READ,
    PERMISSIONS.MASTERS_READ,
    PERMISSIONS.VERSIONS_READ,
    PERMISSIONS.KYC_READ_MASKED,
  ],
};

export const INFORMATION_STATUS = {
  YES: 'YES',
  NO: 'NO',
  NOT_PROVIDED: 'NOT_PROVIDED',
  PENDING: 'PENDING',
};

export const INFORMATION_STATUS_VALUES = Object.values(INFORMATION_STATUS);

export const APPLICABILITY = {
  APPLICABLE: 'APPLICABLE',
  NOT_APPLICABLE: 'NOT_APPLICABLE',
  NOT_CONFIRMED: 'NOT_CONFIRMED',
};

export const APPLICABILITY_VALUES = Object.values(APPLICABILITY);

export const EXTENT_UNITS = {
  ACRES: 'ACRES',
  GUNTAS: 'GUNTAS',
  CENTS: 'CENTS',
  SQ_YARDS: 'SQ_YARDS',
};

export const EXTENT_UNIT_VALUES = Object.values(EXTENT_UNITS);

export const TRANSACTION_TYPES = {
  SALE: 'SALE',
  DEVELOPMENT: 'DEVELOPMENT',
  OTHERS: 'OTHERS',
};

export const TRANSACTION_TYPE_VALUES = Object.values(TRANSACTION_TYPES);

export const PARTY_TYPES = {
  INDIVIDUAL: 'INDIVIDUAL',
  ORGANIZATION: 'ORGANIZATION',
};

export const PARTY_ROLES = {
  APPLICANT: 'APPLICANT',
  CO_APPLICANT: 'CO_APPLICANT',
  FIRM_COMPANY: 'FIRM_COMPANY',
  PROMOTER: 'PROMOTER',
};

export const PARTY_ROLE_VALUES = Object.values(PARTY_ROLES);

export const YEAR_CLASSIFICATION = {
  FINANCIAL_YEAR: 'FINANCIAL_YEAR',
  ASSESSMENT_YEAR: 'ASSESSMENT_YEAR',
  NOT_CONFIRMED: 'NOT_CONFIRMED',
};

export const VALUATION_BASIS = {
  TOTAL: 'TOTAL',
  RATE_PER_UNIT: 'RATE_PER_UNIT',
  NOT_CONFIRMED: 'NOT_CONFIRMED',
};

export const MEDIA_STATUS = {
  PENDING_UPLOAD: 'PENDING_UPLOAD',
  UPLOADING: 'UPLOADING',
  UPLOADED: 'UPLOADED',
  SCANNING: 'SCANNING',
  PROCESSING: 'PROCESSING',
  CLEAN: 'CLEAN',
  INFECTED: 'INFECTED',
  FAILED: 'FAILED',
  ARCHIVED: 'ARCHIVED',
};

export const JOB_STATUS = {
  QUEUED: 'QUEUED',
  RUNNING: 'RUNNING',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
};

export const JOB_TYPES = {
  SCAN_AND_PROCESS_MEDIA: 'SCAN_AND_PROCESS_MEDIA',
  GENERATE_REPORT: 'GENERATE_REPORT',
  GENERATE_EXPORT: 'GENERATE_EXPORT',
  CLEANUP_ABANDONED_UPLOADS: 'CLEANUP_ABANDONED_UPLOADS',
};

export const AUDIT_ACTIONS = {
  CREATE: 'CREATE',
  VIEW: 'VIEW',
  UPDATE: 'UPDATE',
  ARCHIVE: 'ARCHIVE',
  RESTORE: 'RESTORE',
  LINK_PROPERTY: 'LINK_PROPERTY',
  UNLINK_PROPERTY: 'UNLINK_PROPERTY',
  UPLOAD_FILE: 'UPLOAD_FILE',
  DOWNLOAD_FILE: 'DOWNLOAD_FILE',
  ARCHIVE_FILE: 'ARCHIVE_FILE',
  GENERATE_REPORT: 'GENERATE_REPORT',
  EXPORT: 'EXPORT',
  REVEAL_KYC: 'REVEAL_KYC',
  LOGIN: 'LOGIN',
  LOGIN_FAILURE: 'LOGIN_FAILURE',
  LOGOUT: 'LOGOUT',
  MFA_CHANGE: 'MFA_CHANGE',
  USER_CREATE: 'USER_CREATE',
  USER_UPDATE: 'USER_UPDATE',
  PERMISSION_CHANGE: 'PERMISSION_CHANGE',
  MASTER_DATA_CHANGE: 'MASTER_DATA_CHANGE',
  SEARCH: 'SEARCH',
};

export const MASTER_CATEGORIES = {
  BANK: 'BANK',
  LOAN_TYPE: 'LOAN_TYPE',
  BORROWER_TYPE: 'BORROWER_TYPE',
  PROPERTY_TYPE: 'PROPERTY_TYPE',
  LAND_USE: 'LAND_USE',
  DOCUMENT_CATEGORY: 'DOCUMENT_CATEGORY',
  PROPOSAL_STATUS: 'PROPOSAL_STATUS',
};

export const LOCATION_LEVELS = {
  STATE: 'STATE',
  DISTRICT: 'DISTRICT',
  MANDAL: 'MANDAL',
  VILLAGE: 'VILLAGE',
};

export const PROPERTY_MEDIA_LIMITS = {
  MAX_IMAGES: 50,
  MAX_VIDEOS: 10,
};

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

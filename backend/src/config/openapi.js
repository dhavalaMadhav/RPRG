export const openApiSpec = {
  openapi: '3.1.0',
  info: {
    title: 'RPRG Portal — ATFMS REST API',
    version: '1.0.0',
    description:
      'Asset-Backed Transaction Finance Management System API for RPRG Law Firm, Hyderabad. Built by Halftone Systems (HTS).',
  },
  servers: [{ url: '/api/v1' }],
  components: {
    securitySchemes: {
      cookieAuth: { type: 'apiKey', in: 'cookie', name: 'rprg_access' },
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
    },
  },
  security: [{ cookieAuth: [] }, { bearerAuth: [] }],
  paths: {
    '/auth/login': { post: { summary: 'Authenticate email & password (step 1 before MFA)' } },
    '/auth/mfa/setup': { post: { summary: 'Generate TOTP secret & QR code for MFA enrollment' } },
    '/auth/mfa/verify': { post: { summary: 'Verify 6-digit TOTP code and establish session' } },
    '/auth/mfa/recovery': { post: { summary: 'Authenticate with single-use MFA recovery code' } },
    '/auth/refresh': { post: { summary: 'Rotate refresh token and issue new access token' } },
    '/auth/logout': { post: { summary: 'Revoke active session' } },
    '/properties': {
      get: { summary: 'List registered properties with server-side filters & pagination' },
      post: { summary: 'Register a new property (RPRG/PD/YYYY/NNNN)' },
    },
    '/properties/duplicate-check': {
      post: { summary: 'Check candidate duplicate properties by survey no., location, owner, mobile' },
    },
    '/properties/{id}': {
      get: { summary: 'Get property details with linked proposals and counts' },
      patch: { summary: 'Update property with optimistic concurrency (HTTP 409 on conflict)' },
      delete: { summary: 'Soft-archive property (blocked if linked to active proposals)' },
    },
    '/proposals': {
      get: { summary: 'List loan proposals with server-side filters & pagination' },
      post: { summary: 'Create a loan proposal (RPRG/LP/YYYY/NNNN)' },
    },
    '/proposals/{id}': {
      get: { summary: 'Get loan proposal details (KYC masked by default)' },
      patch: { summary: 'Update loan proposal with optimistic concurrency (HTTP 409 on conflict)' },
      delete: { summary: 'Soft-archive loan proposal' },
    },
    '/proposals/{id}/properties': {
      get: { summary: 'List properties linked to proposal' },
      post: { summary: 'Link an existing property master record to proposal' },
    },
    '/kyc/{id}/reveal': {
      post: { summary: 'Authorized audited reveal of encrypted PAN/Aadhaar after step-up MFA' },
    },
    '/kyc/search-pan': {
      post: { summary: 'Authorized exact PAN search via keyed HMAC blind index' },
    },
    '/search': { post: { summary: 'Global smart search across proposals and properties' } },
    '/reports/generate': { post: { summary: 'Generate immutable PDF or DOCX report snapshot' } },
    '/exports': { post: { summary: 'Export registers as XLSX or CSV with formula-injection protection' } },
    '/dashboard/summary': { get: { summary: 'Live aggregated dashboard KPIs and recent records' } },
    '/audit-logs': { get: { summary: 'Query append-only audit trail' } },
  },
};

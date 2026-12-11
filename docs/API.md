# RPRG Portal — ATFMS: REST API Reference (`/api/v1`)

Interactive OpenAPI 3.1 documentation is mounted at `/api/docs` (and `/api/docs.json`) in non-production environments.

## Response Envelopes
- **Single item**: `{ "success": true, "data": { ... } }`
- **Paginated list**: `{ "success": true, "data": [...], "pagination": { "page": 1, "limit": 20, "total": 125, "totalPages": 7 } }`
- **Error**: `{ "success": false, "error": { "code": "...", "message": "...", "details": [] }, "requestId": "..." }`

## Endpoint Groups
- **Auth**: `POST /auth/login`, `/auth/mfa/setup`, `/auth/mfa/verify`, `/auth/mfa/recovery`, `/auth/mfa/step-up`, `/auth/mfa/recovery-codes`, `/auth/refresh`, `/auth/logout`, `/auth/logout-all`, `/auth/forgot-password`, `/auth/reset-password`, `/auth/change-password`, `GET /auth/me`, `GET /auth/sessions`, `DELETE /auth/sessions/:id`
- **Properties**: `GET/POST /properties`, `POST /properties/duplicate-check`, `GET/PATCH/DELETE /properties/:id`, `POST /properties/:id/restore`, `PATCH /properties/:id/location`, `GET /properties/:id/{proposals,media,documents,versions,activity,reports}`
- **Proposals**: `GET/POST /proposals`, `GET/PATCH/DELETE /proposals/:id`, `POST /proposals/:id/restore`, `GET/POST /proposals/:id/properties`, `DELETE /proposals/:id/properties/:propertyId`, `GET /proposals/:id/{documents,versions,activity,reports}`
- **Parties & KYC**: `GET/POST /parties`, `GET/PATCH /parties/:id`, `POST /kyc/:id/reveal`, `POST /kyc/search-pan`
- **Uploads & Media**: `POST /uploads/initiate`, `POST /uploads/:id/parts`, `GET /uploads/:id/status`, `POST /uploads/:id/complete`, `POST /uploads/:id/abort`, `GET/PATCH/DELETE /media/:id`, `GET /media/:id/access`, `GET/DELETE /documents/:id`, `GET /documents/:id/access`
- **Search & Dashboard**: `POST /search`, `GET /dashboard/{summary,trends,attention,activity}`
- **Reports & Exports**: `GET /report-templates`, `GET /reports`, `POST /reports/preview`, `POST /reports/generate`, `GET /reports/:id`, `GET /reports/:id/status`, `GET /reports/:id/download`, `POST /exports`
- **Administration**: `GET/POST /users`, `GET/PATCH /users/:id`, `POST /users/:id/{deactivate,activate,revoke-sessions,reset-mfa}`, `GET /roles`, `PATCH /roles/:id`, `GET /permissions`, `GET /masters`, `GET/POST /masters/locations`, `PATCH /masters/locations/:id`, `GET/POST /masters/:category`, `PATCH /masters/:category/:id`, `GET /audit-logs`, `GET /audit-logs/:id`, `GET /archived`
- **Settings & Health**: `GET/PATCH /settings/profile`, `GET/PATCH /settings/preferences`, `GET /notifications`, `PATCH /notifications/:id/read`, `GET /api/health`, `GET /api/ready`

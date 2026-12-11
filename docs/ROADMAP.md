# RPRG Portal — ATFMS: Implementation Roadmap & Phase Boundaries

## Phase 1 — MVP (Implemented in Current Deliverable)
- Authentication, mandatory TOTP MFA, session rotation, password reset, and initial admin bootstrap.
- Role-based access control (`SUPER_ADMIN`, `EDITOR`, `VIEWER`) with 28 granular server-enforced permissions.
- Property Detail Management (all fields from `RPRG Property Detail.pdf`, multi-owner, multi-survey parcels, four-state flags, valuation triple, GeoJSON map pin, duplicate check, original form print view).
- Loan Proposal Management (all Page 1 & Page 2 fields from `Loan Proposal Form.docx`, multi-party, encrypted PAN/masked Aadhaar with step-up reveal, dynamic ITR year matrix, GST, existing loans, narrative sections, document checklist, provisional form print view).
- Many-to-many `proposalProperties` linking without duplicating master property data.
- Protected media & document upload pipeline (50 images / 10 videos up to 500 MB, resumable chunks, durable MongoDB job queue, MIME/ClamAV/Sharp/FFmpeg worker pipeline).
- Indexed global smart search (`Ctrl+K` & `/search`) with Indian name fuzzy matching (`Reddy` <-> `Reddi`) and geographic hierarchy filtering.
- Server-side PDF (Puppeteer), Word (`docx`), Excel (`ExcelJS`), and CSV generation with immutable `reportSnapshots` and English/Telugu/Hindi label & content preservation.
- Record versioning (HTTP 409 conflict detection + side-by-side diff), soft delete/archival, append-only audit logs, master data, user management, live dashboard, and settings.

## Phase 2 — Enhancements (Extension Points Documented, Out of MVP Scope)
- Advanced MIS analytics dashboards.
- Official RPT-05, RPT-06, RPT-07, and RPT-09 templates once definitions are supplied.
- Multi-property interactive map views.
- Bulk Excel/CSV import (import schema & validation interfaces prepared in `backend/src/reports/excel/importSchema.js`).
- Saved searches, duplicate record merging workflow, comments, expanded activity timeline, formal review/approval workflow, and full Telugu UI localization.
- Optional AI add-ons behind feature flags (OCR for English/Telugu/Hindi deeds, semantic Atlas Vector Search, AI duplicate ranking, draft summaries — always with PAN/Aadhaar masking and human confirmation).

## Phase 3 — Advanced Features (Extension Points Documented, Out of MVP Scope)
- Email, SMS, and WhatsApp external alerts; court hearing reminders.
- Official PAN/GST verification API integrations.
- Offline PWA field capture.
- Electronic signatures (e-Sign).
- Property polygon boundaries.
- Google Drive / OneDrive synchronization and government land-record cross-checks.

# RPRG Portal — ATFMS: Requirements Traceability Matrix

This document maps business requirements from the four source documents (`RPRG Portal - Synopsis.docx`, `RPRG Portal - Pitch Deck.pdf`, `RPRG Property Detail.pdf`, `Loan Proposal Form.docx`) to frontend pages/components, backend endpoints, MongoDB schemas/fields, and verification tests.

---

## 1. Property Detail Form (`RPRG Property Detail.pdf`) Traceability

| Source Field / Section | Original Label | Frontend Route & Component | Backend Endpoint | MongoDB Field (`properties` / `parties`) | Test Coverage |
|---|---|---|---|---|---|
| Heading / Record ID | `RPRG LAW FIRM` / Auto ID | `/properties`, `/properties/:id`, `OriginalPropertyFormView` | `POST /api/v1/properties`, `GET /api/v1/properties/:id` | `properties.propertyNumber` (`RPRG/PD/YYYY/NNNN`) | `properties.test.js` |
| Date | `Date :` | `/properties/new`, `PropertyForm` | `POST /api/v1/properties` | `properties.propertyDate` | `properties.test.js` |
| Owner Block | `Owner / Contact No. / Email ID / Address` | `OwnerFields` (multi-owner repeatable) | `POST /api/v1/properties`, `PATCH /api/v1/properties/:id` | `properties.owners[].partyId` -> `parties.{name, mobile, email, address}` | `properties.test.js` |
| Reference Block | `Reference Name / Contact No. / Email ID / Address` | `PartyFields` (Reference section) | `POST /api/v1/properties` | `properties.referencePartyId` -> `parties.{name, mobile, email, address}` | `properties.test.js` |
| Land Table Row | `Property Details`, `Extent`, `Sy. No.`, `Village`, `Mandal/Taluq`, `District` (+ State) | `SurveyParcelTable` (repeatable rows) | `POST /api/v1/properties`, `GET /api/v1/masters/locations` | `properties.parcels[].{propertyDetails, extent, extentUnit, surveyNumber, normalizedSurveyNumber, stateId, districtId, mandalId, villageId}` | `properties.test.js`, `search.test.js` |
| Title | `Title` | `PropertyForm` Section E | `POST/PATCH /api/v1/properties` | `properties.titleDetails` | `properties.test.js` |
| Transaction Type | `Sale / Dev. / Others` | `PropertyForm` Section E | `POST/PATCH /api/v1/properties` | `properties.transactionType`, `properties.transactionOtherDetails` | `properties.test.js` |
| Land Use / Zone | `Nature of Land use / zone` | `PropertyForm` Section E | `POST/PATCH /api/v1/properties` | `properties.landUseId`, `properties.landUseNotes` | `properties.test.js` |
| Third-Party Agreements | `Any Third Party Agreements` | `DocumentStatusSelector` + repeatable entries | `POST/PATCH /api/v1/properties` | `properties.thirdPartyAgreements.{status, entries[]}` (4-state enum) | `properties.test.js` |
| Court Cases | `Court Cases` | `DocumentStatusSelector` + repeatable entries | `POST/PATCH /api/v1/properties` | `properties.courtCases.{status, entries[]}` (4-state enum) | `properties.test.js` |
| Owner Rate | `Owner Rate` | `PropertyForm` Section H (`CurrencyInput`) | `POST/PATCH /api/v1/properties` | `properties.valuations.ownerRate` (`Decimal128` + basis/unit/date/remarks) | `properties.test.js` |
| Card Value | `Card Value` | `PropertyForm` Section H (with neutral tooltip) | `POST/PATCH /api/v1/properties` | `properties.valuations.cardValue` (`Decimal128` + basis/unit/date/remarks) | `properties.test.js` |
| Market Value | `Market Value` | `PropertyForm` Section H | `POST/PATCH /api/v1/properties` | `properties.valuations.marketValue` (`Decimal128` + basis/unit/date/remarks) | `properties.test.js` |
| Other Issues | `Any Other Issues` | `PropertyForm` Section I | `POST/PATCH /api/v1/properties` | `properties.otherIssues`, `properties.otherIssuesStatus` | `properties.test.js` |
| General Notes | `General Notes` | `PropertyForm` Section I | `POST/PATCH /api/v1/properties` | `properties.generalNotes` | `properties.test.js` |
| Landmark | `Land Mark Of Property` | `PropertyForm` Section J | `POST/PATCH /api/v1/properties` | `properties.landmark` | `properties.test.js` |
| Map Pin | Pitch Deck: 1 Google Map pin per property | `MapPicker` (`/properties/:id` Map tab) | `PATCH /api/v1/properties/:id/location` | `properties.location` (`GeoJSON Point [lng, lat]`, `2dsphere` index) | `properties.test.js` |
| Media & Docs | Pitch Deck: 50 images, 10 videos (500 MB), documents | `FileUploader`, `MediaGallery`, `DocumentTable` | `/api/v1/uploads/*`, `/api/v1/media/*`, `/api/v1/documents/*` | `mediaFiles`, `documents` | `media.test.js` |

---

## 2. Loan Proposal Form (`Loan Proposal Form.docx`) Traceability

| Source Section & Page | Original Label | Frontend Route & Component | Backend Endpoint | MongoDB Field (`loanProposals` / `proposalProperties`) | Test Coverage |
|---|---|---|---|---|---|
| Page 1 Sec 1 | `S. No.` | `/proposals`, `/proposals/:id`, `OriginalProposalFormView` | `POST /api/v1/proposals` | `loanProposals.proposalNumber` (`RPRG/LP/YYYY/NNNN`) | `proposals.test.js` |
| Page 1 Sec 1 | `Date` | `ProposalForm` Step 1 | `POST /api/v1/proposals` | `loanProposals.proposalDate` | `proposals.test.js` |
| Page 1 Sec 1 | `Borrower Name & Address`, `Mobile No. / Email ID` | `ProposalForm` Step 1 (`PartyFields`) | `POST/PATCH /api/v1/proposals` | `loanProposals.borrowerPartyId` -> `parties` | `proposals.test.js` |
| Page 1 Sec 1 | `Reference Name & Address` | `ProposalForm` Step 1 (`PartyFields`) | `POST/PATCH /api/v1/proposals` | `loanProposals.referencePartyId` -> `parties` | `proposals.test.js` |
| Page 1 Sec 2 | `KYC Documents` (Applicant, Co-applicant, Firm/Company; PAN & Aadhaar) | `ProposalForm` Step 2 (`KYCMatrix`) | `POST/PATCH /api/v1/proposals`, `POST /api/v1/kyc/:id/reveal` | `loanProposals.kycRecords[]` (encrypted `panEncrypted`, `aadhaarEncrypted`, 4-state status, applicability) | `proposals.test.js`, `security.test.js` |
| Page 1 Sec 3 | `Income Tax Returns (ITR)` (2026–27, 2025–26, 2024–25 + dynamic years) | `ProposalForm` Step 3 (`ITRMatrix`) | `POST/PATCH /api/v1/proposals` | `loanProposals.itrRecords[]` (`partyRole`, `yearLabel`, `yearClassification`, `status`, `remarks`, `documentIds`) | `proposals.test.js` |
| Page 1 Sec 4 | `Nature of Loan`, `GST Details`, `Notes` | `ProposalForm` Step 4 | `POST/PATCH /api/v1/proposals` | `loanProposals.loanTypeId`, `loanProposals.gstRecords[]`, `loanProposals.notes` | `proposals.test.js` |
| Page 2 Sec 5 | `Loan Details` table (`Nature of Loan`, `Loan Amount`, `EMI`, `Bank`, `Remarks`) | `ProposalForm` Step 5 (`LoanDetailsTable`) | `POST/PATCH /api/v1/proposals` | `loanProposals.existingLoans[]` (`Decimal128` amounts, `emiStatus`) | `proposals.test.js` |
| Page 2 Sec 6 | `Property Details`, `Card Value`, `Market Value`, `Loan Amount Required` | `ProposalForm` Step 6 (`PropertySelector`) | `POST /api/v1/proposals/:id/properties`, `DELETE .../properties/:propertyId` | `proposalProperties` join collection + `loanProposals.requestedLoanAmount` (`Decimal128`) | `relationships.test.js` |
| Page 2 Sec 7 | `Details of the Promoter / Borrower` | `ProposalForm` Step 7 | `POST/PATCH /api/v1/proposals` | `loanProposals.promoterBorrowerDetails` | `proposals.test.js` |
| Page 2 Sec 7 | `Nature of the Loan` (narrative) | `ProposalForm` Step 8 | `POST/PATCH /api/v1/proposals` | `loanProposals.natureOfLoanNarrative` | `proposals.test.js` |
| Synopsis / Checklist | Supporting Document Checklist | `ProposalForm` Step 9 | `POST/PATCH /api/v1/proposals` | `loanProposals.documentChecklist[]` (4-state status) | `proposals.test.js` |

---

## 3. Shared Platform & Security Requirements Traceability

| Requirement Area | Frontend Route / Component | Backend Module / Endpoint | Database Collection | Test Coverage |
|---|---|---|---|---|
| Auth & Mandatory TOTP MFA | `/login`, `/mfa`, `/forgot-password`, `/reset-password` | `auth.routes.js`, `auth.service.js`, `mfa.service.js` | `users`, `sessions`, `mfaCredentials`, `passwordResetTokens` | `auth.test.js` |
| RBAC (Super Admin, Editor, Viewer) | `PermissionGuard`, `RequireAuth` | `authorize.middleware.js`, `permissions/` | `roles`, `permissions` | `rbac.test.js` |
| Global Smart Search & Fuzzy Match | `/search`, `Topbar` (`Ctrl+K` Command Palette) | `POST /api/v1/search`, `search.service.js` | `loanProposals`, `properties`, `parties`, `locations` | `search.test.js` |
| Duplicate Property Detection | `DuplicateDetectionDialog`, `PropertyComparison` | `POST /api/v1/properties/duplicate-check` | `properties`, `parties` | `properties.test.js` |
| Report Generation & Immutable Snapshots | `/reports`, `/reports/new`, `/reports/:id` | `reports.routes.js`, `pdf/`, `word/`, `jobs/` | `reportTemplates`, `reportSnapshots`, `jobs` | `reports.test.js` |
| Excel & CSV Exports | Export button on `/proposals`, `/properties`, `/audit-logs` | `POST /api/v1/exports`, `excel/` | `jobs`, `auditLogs` | `reports.test.js` |
| Optimistic Concurrency (HTTP 409) | Conflict dialog in `ProposalForm` / `PropertyForm` | `version.service.js` | `recordVersions`, `loanProposals`, `properties` | `concurrency.test.js` |
| Soft Delete & Archival | `/archived`, Archive/Restore dialogs | `DELETE/POST .../restore`, `GET /api/v1/archived` | `deletedAt`, `deletedBy`, `deletionReason` | `properties.test.js`, `proposals.test.js` |
| Audit Logging | `/audit-logs`, `AuditTimeline` | `audit.service.js`, `GET /api/v1/audit-logs` | `auditLogs` (append-only) | `security.test.js`, `audit.test.js` |
| Master Data & Locations | `/master-data` | `masters.routes.js`, `masters.service.js` | `masterData`, `locations` | `masters.test.js` |
| User Management | `/users`, `/users/new`, `/users/:id` | `users.routes.js`, `users.service.js` | `users`, `sessions`, `mfaCredentials` | `rbac.test.js`, `auth.test.js` |
| Dashboard | `/dashboard` | `GET /api/v1/dashboard/*` | Aggregations on `loanProposals`, `properties`, `auditLogs`, `mediaFiles` | `dashboard.test.js` |
| Settings & Help | `/settings/*`, `/help` | `/api/v1/settings/*`, `/api/v1/notifications` | `users`, `sessions`, `systemSettings`, `notifications` | `e2e/app.spec.js` |

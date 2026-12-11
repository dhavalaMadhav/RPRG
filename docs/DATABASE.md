# RPRG Portal — ATFMS: MongoDB Database Schema & Indexing

## 1. Collections
| Collection | Purpose |
|---|---|
| `users` | Internal employee accounts, Argon2id password hashes, role, status, preferences |
| `roles` | Configurable role-to-permission mappings (`SUPER_ADMIN`, `EDITOR`, `VIEWER`) |
| `sessions` | Server-side hashed refresh tokens, token family IDs for reuse detection, step-up timestamps |
| `mfaCredentials` | AES-256-GCM encrypted TOTP secrets, replay tracking, hashed single-use recovery codes |
| `passwordResetTokens` | Expiring single-use hashed tokens for activation and password reset |
| `parties` | Reusable individuals/organizations (borrowers, owners, references, co-applicants) |
| `locations` | Hierarchical `STATE -> DISTRICT -> MANDAL -> VILLAGE` geography |
| `masterData` | Configurable reference lists (banks, loan types, borrower types, property types, land use, doc categories, proposal statuses) |
| `properties` | Master Property Detail records (`RPRG/PD/YYYY/NNNN`), multi-owner refs, survey parcels, 4-state legal flags, Decimal128 valuations, GeoJSON `Point` |
| `loanProposals` | Loan Proposal records (`RPRG/LP/YYYY/NNNN`), borrower/reference/parties, encrypted KYC, dynamic ITR matrix, GST, Decimal128 existing loans, narratives, checklist |
| `proposalProperties` | Many-to-many join collection linking proposals and properties without duplicating master property data |
| `mediaFiles` | Property image/video metadata, chunked upload session state, scan status, thumbnail/preview keys |
| `documents` | Supporting PDF/Word document metadata, category, scan status |
| `reportTemplates` | Configurable report template registry (`PROV_PROPERTY_FORM`, `PROV_LOAN_PROPOSAL_FORM`, etc.) |
| `reportSnapshots` | Immutable issued reports freezing `snapshotData`, source versions, and SHA-256 checksum |
| `recordVersions` | Historical redacted snapshots and computed field diffs (`added`, `removed`, `updated`) |
| `auditLogs` | Append-only audit events with redacted metadata |
| `numberSequences` | Atomic year-scoped counters for `RPRG/LP`, `RPRG/PD`, and `RPRG/RPT` |
| `jobs` | Durable background queue with leases, attempts, exponential backoff, and idempotency keys |
| `notifications` | In-app notifications |
| `systemSettings` | Configurable system settings |
| `schemaMigrations` | Applied migration tracking |

## 2. Key Indexes
- `users`: unique `normalizedEmail`
- `properties`: unique `propertyNumber`, `deletedAt + updatedAt`, `parcels.normalizedSurveyNumber + parcels.villageId`, geographic hierarchy compound index, `ownerSearchNames`, `ownerSearchMobiles`, sparse `2dsphere` index on `location`
- `loanProposals`: unique `proposalNumber`, `deletedAt + status + createdAt`, `borrowerSearchName`, `borrowerPhoneticName`, `borrowerSearchMobile`, sparse `kycRecords.panBlindIndex`
- `proposalProperties`: partial unique index `(proposalId, propertyId)` where `deletedAt: null`
- `recordVersions`: unique `(resourceType, resourceId, version)`
- `jobs`: `(status, runAt, leaseUntil)`, unique sparse `idempotencyKey`

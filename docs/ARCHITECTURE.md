# RPRG Portal — ATFMS: System Architecture

## 1. Architectural Pattern
Modular monolith built with Node.js (Express.js ES modules), MongoDB Atlas (Mongoose), and a React.js (Vite + JavaScript ES6+) SPA. Background media validation, ClamAV malware scanning, Sharp/FFmpeg derivative processing, and asynchronous report jobs run in an independent Node.js worker process (`backend/src/worker.js`) backed by a durable MongoDB `jobs` collection.

## 2. Backend Layers (`backend/src/`)
- **Config & Environment (`config/`)**: Zod-validated startup environment (`env.js`), redacted Pino structured logger (`logger.js`), OpenAPI 3.1 spec (`openapi.js`).
- **Database (`database/`)**: Mongoose connection pool, readiness checks, and MongoDB multi-document ACID transaction helper (`runInTransaction`).
- **Models (`models/`)**: 22 domain collections with explicit optimistic concurrency (`version`), soft-delete fields (`deletedAt`, `deletedBy`, `deletionReason`), Decimal128 financial/extent fields, and compound/partial/2dsphere indexes.
- **Security (`security/`)**:
  - `encryption/fieldCrypto.js`: AES-256-GCM field encryption (with AWS KMS envelope option in production) and HMAC-SHA256 blind indexing for authorized exact PAN search.
  - `authentication/`: Argon2id password hashing, JWT short-lived access tokens + rotating hashed refresh tokens, TOTP MFA (`otplib` + `qrcode`) with encrypted secrets and single-use recovery codes.
  - `permissions/rbac.js`: Deny-by-default RBAC with 31 granular permission identifiers and extensible record-level scope filtering.
- **Middleware (`middleware/`)**: Request ID correlation, Cookie/Bearer JWT auth, double-submit CSRF protection (`X-CSRF-Token`), NoSQL operator injection rejection, Zod request validation, rate limiting, and centralized error formatting.
- **Services (`services/`)**: Business logic for Auth, Users, Masters/Locations, Parties, Properties, Proposals, Media/Uploads, Search, Dashboard aggregations, Reports, Versioning, Audit, Sequences, and Jobs.
- **Reports & Storage (`reports/`, `storage/`)**: Storage adapter (`LocalStorageAdapter` for protected non-public dev storage, `S3StorageAdapter` for private AWS S3 + KMS), canonical report data builder shared by Puppeteer PDF and `docx` Word generators, and `ExcelJS`/CSV exporters with formula-injection neutralization.

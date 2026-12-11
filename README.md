# RPRG Portal — ATFMS
**Asset-Backed Transaction Finance Management System**

- **Client**: RPRG Law Firm, Hyderabad
- **Developed by**: Halftone Systems (HTS)
- **Currency & Timezone**: INR (`₹`), `Asia/Kolkata`

---

## 1. Overview
RPRG Portal — ATFMS replaces paper forms, Word files, PDFs, and phone galleries with a centralized, searchable, role-controlled, and audit-ready enterprise web application consisting of two interconnected modules:
1. **Property Detail Management** (`RPRG/PD/YYYY/NNNN`): Multi-owner, multi-survey parcels, four-state flags (`YES`, `NO`, `NOT_PROVIDED`, `PENDING`), separate `Owner Rate`, `Card Value`, and `Market Value`, GeoJSON map pin, duplicate detection, media gallery (up to 50 images, 10 videos up to 500 MB), documents, and faithful landscape Property Detail PDF/Word output.
2. **Loan Proposal Management** (`RPRG/LP/YYYY/NNNN`): Structured 10-step Page 1 & Page 2 workflow, encrypted PAN & masked Aadhaar with step-up MFA reveal, dynamic ITR year matrix, GST details, existing loans, requested loan amount, narratives, checklist, and many-to-many linking (`proposalProperties`) to master property records.

> **Business Boundary**: RPRG Portal is an information management platform. It does not sanction/approve loans, calculate interest/EMI schedules, issue legal opinions, or compute official valuations.

---

## 2. Technology Stack
- **Frontend**: React 18, Vite, JavaScript (ES6+/JSX), React Router, Tailwind CSS, Swiss/Apple design tokens, React Hook Form, Zod, TanStack Table, TanStack Query, Recharts, Axios, Lucide React, Headless UI.
- **Backend**: Node.js 22, Express.js (ES modules), Mongoose, MongoDB Atlas, Zod, Argon2id, JWT + TOTP MFA (`otplib`), Helmet, CORS, Pino (redacted), Puppeteer PDF, `docx` Word, `ExcelJS` XLSX, CSV, Sharp, FFmpeg, ClamAV.
- **Background Worker**: Separate Node.js process (`backend/src/worker.js`) backed by a durable MongoDB `jobs` collection with atomic leasing, retries, backoff, and idempotency.

---

## 3. Prerequisites
- Node.js 22+ LTS and npm 10+
- MongoDB Atlas (or local MongoDB Replica Set for transactions)
- Optional local infrastructure via Docker Compose (`docker-compose.yml`): ClamAV (`clamd:3310`)
- Chrome / Edge / Chromium installed for Puppeteer PDF generation (`PUPPETEER_EXECUTABLE_PATH`)

---

## 4. Installation & Environment Configuration
```bash
npm install
npm run install:all
```

Copy example environment files and populate secrets (never commit real `.env` files):
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Required secrets in `backend/.env` (each must be a distinct, cryptographically random string of at least 32 characters):
- `MONGODB_URI` (replace `<db_password>` with URL-encoded Atlas user password)
- `MONGODB_DB_NAME=rprg_portal` (or `rprg_portal_dev` for development)
- `JWT_ACCESS_SECRET`
- `JWT_REFRESH_SECRET`
- `FIELD_ENCRYPTION_KEY`
- `PAN_SEARCH_HMAC_KEY`
- `MFA_ENCRYPTION_KEY`
- `INITIAL_ADMIN_EMAIL` & `INITIAL_ADMIN_PASSWORD` (for initial bootstrap)

Optional external integrations:
- `VITE_GOOGLE_MAPS_API_KEY` in `frontend/.env` (interactive map picker; manual coordinates & Google Maps link remain functional if unset)
- `CLAMAV_HOST` / `CLAMAV_PORT` (`CLAMAV_ENABLED=true` fails closed if `clamd` is unreachable)
- `STORAGE_DRIVER=local` (protected `./private-uploads` outside webroot) or `STORAGE_DRIVER=s3` with `AWS_S3_BUCKET` & `AWS_KMS_KEY_ID`
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`
- `SUPPORT_EMAIL`, `SUPPORT_PHONE`

---

## 5. Database Setup, Bootstrap Admin & Development Seed
1. **Create indexes & run initial migrations**:
   ```bash
   npm run create:indexes
   npm --prefix backend run migrate
   ```
2. **Bootstrap the initial Super Administrator**:
   ```bash
   npm run bootstrap:admin
   ```
   Sign in at `/login` and complete mandatory TOTP MFA enrollment (QR code + 8 recovery codes).
3. **Optional development seed** (non-production only; inserts fictional Telangana sample data):
   ```bash
   npm run seed:dev
   ```

---

## 6. Running the Application
Start API, Background Worker, and Vite Frontend together:
```bash
npm run dev
```
Or run processes individually:
```bash
npm run dev:api       # http://localhost:5000 (OpenAPI at /api/docs in non-prod)
npm run dev:worker    # Durable MongoDB job processor
npm run dev:web       # http://localhost:5173
```

With Docker Compose (includes ClamAV):
```bash
docker compose up --build
```

---

## 7. Testing, Linting & Production Build
```bash
npm run lint
npm run test          # Runs backend (isolated MongoMemoryReplSet) + frontend Vitest suites
npm run build         # Production Vite build (frontend/dist)
npm run test:e2e      # Playwright browser E2E (requires running API + Web servers)
```

---

## 8. Documentation Index
- [Requirements Traceability](docs/REQUIREMENTS_TRACEABILITY.md)
- [Assumptions & Pending Confirmations](docs/ASSUMPTIONS.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Database Schema](docs/DATABASE.md)
- [API Reference](docs/API.md)
- [Security Controls](docs/SECURITY.md)
- [Deployment & DR](docs/DEPLOYMENT.md)
- [Roadmap & Phase Boundaries](docs/ROADMAP.md)
- [Test Report](docs/TEST_REPORT.md)

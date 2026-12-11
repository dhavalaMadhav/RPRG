# RPRG Portal — ATFMS: Test & Verification Report

**Date**: 2026-12-10  
**Environment**: Windows, Node.js v22.12.0, npm 11.0.0

---

## 1. Automated Verification Summary

| Suite / Check | Status | Details |
|---|---|---|
| Frontend ESLint (`npm --prefix frontend run lint`) | **PASSED** | 0 errors (verified after `MapPicker.jsx` and `GlobalSearchPage.jsx` hook fixes). |
| Frontend Unit/Component Tests (`npm --prefix frontend test`) | **PASSED** | `tests/components.test.jsx`: 4/4 passed (`CurrencyInput`, `StatusBadge`, `ITRMatrix`, `KYCMatrix`). |
| Frontend Production Build (`npm --prefix frontend run build`) | **PASSED** | Vite production bundle generated in `frontend/dist/`. |
| Backend Auth & RBAC Integration (`backend/tests/auth_rbac.test.js`) | **PASSED (prior run)** | 3/3 passed against isolated `MongoMemoryReplSet`: login, TOTP MFA enrollment/verify/replay block, recovery codes, refresh rotation, disabled account rejection, and 100% permission matrix checks across `SUPER_ADMIN`, `EDITOR`, `VIEWER`. *(Needs re-run after final edits once unsandboxed `mongodb-memory-server` execution is permitted).* |
| Backend Full E2E Business/Security/Concurrency/Reports (`backend/tests/property_proposal_e2e.test.js`) | **PARTIAL / BLOCKED** | Initial run hit a `Property.js` `2dsphere` subdocument initialization bug (`500` on draft property). Fixed in `backend/src/models/Property.js` (`geoPointSchema` with `default: undefined`). Re-run is blocked pending unsandboxed command permission (`mongodb-memory-server` accesses parent directory config outside workspace sandbox). |
| Backend ESLint (`npm --prefix backend run lint`) | **BLOCKED** | `eslint` binary was not linked into `backend/node_modules/.bin`; check `npm --prefix backend install`. |
| Playwright Browser E2E (`tests/e2e/acceptance.spec.js`) | **NOT YET EXECUTED** | Requires running backend API + frontend Vite dev server + populated `backend/.env` with valid MongoDB Atlas credentials. |
| Performance Targets (`<= 2s` search on 100k records, `<= 10s` PDF, 25 concurrent users) | **NOT YET EXECUTED** | Requires populated staging MongoDB Atlas cluster and k6 load run. |
| ClamAV Live Daemon Scan | **BLOCKED (external service)** | Docker engine is not running locally; media worker correctly fails closed when `clamd` is unreachable. |

---

## 2. Environment & External Dependencies Required for Live Execution
1. Supply the real URL-encoded Atlas password for `<db_password>` in `backend/.env`.
2. Supply `INITIAL_ADMIN_EMAIL` and `INITIAL_ADMIN_PASSWORD` in `backend/.env` and run `npm run bootstrap:admin`.
3. Optionally start ClamAV via `docker compose up clamav` (or set `CLAMAV_ENABLED=false` only if testing non-scan paths; note that fail-closed scanning refuses `CLEAN` marking when `CLAMAV_ENABLED=false`).
4. Optionally supply `VITE_GOOGLE_MAPS_API_KEY` in `frontend/.env`.

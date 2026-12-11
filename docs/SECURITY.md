# RPRG Portal — ATFMS: Security Architecture & Controls

## 1. Authentication & Sessions
- **Mandatory Two-Factor Authentication (TOTP)**: Login step 1 validates email/password (Argon2id) and issues a short-lived `mfaChallengeToken` only; no authenticated session cookie is created until TOTP or single-use recovery code verification succeeds.
- **Session Rotation & Reuse Detection**: Access tokens (`15m`) and rotating refresh tokens (`7d`, SHA-256 hashed in `sessions`) are stored in `HttpOnly` `SameSite=Lax` cookies (`Secure` in production). Replaying a rotated refresh token revokes the entire token family.
- **CSRF Protection**: Cookie-authenticated state-changing requests require a matching `X-CSRF-Token` header.

## 2. Sensitive KYC Data Protection
- **Encryption at Rest**: Full PAN numbers (and full Aadhaar if explicitly enabled by policy) are encrypted with **AES-256-GCM** using random 12-byte nonces and authentication tags (`FIELD_ENCRYPTION_KEY` in dev, AWS KMS envelope encryption in production).
- **Default Masking**: Ordinary API responses, version snapshots, audit logs, and issued reports never include encrypted payloads or plaintext PAN/Aadhaar; only masked values (`******234F`, `XXXX XXXX 9012`) are returned.
- **Authorized Step-Up Reveal**: Requires `kyc.reveal` permission, recent MFA step-up (`<= 15 min`), and a documented reason; writes an immutable `REVEAL_KYC` audit event.
- **Authorized PAN Search**: Exact matching only via HMAC-SHA256 blind index (`PAN_SEARCH_HMAC_KEY`), separate from encryption keys.

## 3. File Upload & Malware Defense
- Protected storage outside webroot (local adapter in dev, private S3 with KMS SSE in prod).
- Background worker validates file magic bytes (`file-type`), runs ClamAV (`clamdscan`) failing closed if scanner is unavailable, and blocks downloads (`403 FILE_NOT_CLEAN`) until `status === 'CLEAN'`.
- Spreadsheet exports neutralize formula injection (`=`, `+`, `-`, `@`).

## 4. Input & Concurrency Controls
- Centralized Zod validation rejecting unexpected operators (`$gt`, `$where`, dotted keys).
- Optimistic locking (`version`) returning HTTP `409 VERSION_CONFLICT` with `currentVersion`.
- Soft-delete archival only; no hard deletes on business records.

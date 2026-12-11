# RPRG Portal — ATFMS: Deployment & Disaster Recovery Guide

## 1. Target Architecture (AWS Mumbai `ap-south-1`)
- **Frontend**: Static React build served via CloudFront + private S3 origin (or Nginx container behind ALB).
- **Backend API & Worker**: Separate ECS/EC2 services (`node src/server.js` and `node src/worker.js`) behind ALB + AWS WAF with TLS 1.3 and HSTS.
- **Database**: MongoDB Atlas (verify cluster region is **AWS Mumbai `ap-south-1`** before storing client data).
- **Storage & Encryption**: Private S3 bucket (`block_public_acls = true`) with AWS KMS SSE + IAM instance roles (see `infrastructure/terraform/main.tf`).
- **Malware Scanning**: Dedicated ClamAV (`clamd`) container/service reachable on private subnet (`CLAMAV_HOST:3310`).

## 2. Production Readiness & Data Residency Checklist
- [ ] Verify MongoDB Atlas cluster is provisioned in AWS Mumbai (`ap-south-1`).
- [ ] Configure VPC peering / PrivateLink or IP allowlist (never `0.0.0.0/0` in production).
- [ ] Provision 5 distinct 32+ char secrets via AWS Secrets Manager (`JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `FIELD_ENCRYPTION_KEY`, `PAN_SEARCH_HMAC_KEY`, `MFA_ENCRYPTION_KEY`).
- [ ] Configure `VITE_GOOGLE_MAPS_API_KEY` with HTTP referrer restrictions.
- [ ] Configure SMTP relay (`SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`) and support contact details.
- [ ] Review and confirm all 24 items in `docs/ASSUMPTIONS.md` with RPRG Law Firm.

## 3. Backup & Disaster Recovery (RTO <= 4 Hours)
- **Database**: Enable MongoDB Atlas Continuous Cloud Backup (daily snapshots + point-in-time recovery). Retention and RPO to be signed off with RPRG Law Firm.
- **Files**: S3 bucket versioning enabled (`infrastructure/terraform/main.tf`) with cross-AZ durability and lifecycle rules.
- **Restoration Runbook**:
  1. Provision replacement API/Worker tasks via Terraform/Docker in `ap-south-1`.
  2. Restore Atlas snapshot to target cluster and verify `db.runCommand({ ping: 1 })`.
  3. Verify `GET /api/ready` returns `200`, run a test report download and file access check.
  4. Conduct quarterly DR restoration drills and record elapsed RTO.

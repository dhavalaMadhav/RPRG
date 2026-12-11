# RPRG Portal — ATFMS: Assumptions & Pending Client Confirmations

This document records all unconfirmed business requirements, provisional technical decisions, and implementation assumptions for **RPRG Portal — ATFMS (Asset-Backed Transaction Finance Management System)** developed by **Halftone Systems (HTS)** for **RPRG Law Firm, Hyderabad**.

> **Principle**: Where a business rule or definition is not explicitly established in the four source documents (`RPRG Portal - Synopsis.docx`, `RPRG Portal - Pitch Deck.pdf`, `RPRG Property Detail.pdf`, `Loan Proposal Form.docx`), the system implements a conservative, configurable provisional mechanism and documents the pending confirmation below.

---

## 1. Pending Client Confirmations (24 Items)

| # | Area | Unconfirmed Requirement | Provisional Implementation |
|---|---|---|---|
| 1 | **Card Value** | Exact meaning of `Card Value` on the Property Detail form and Loan Proposal form (e.g., government SRO/guideline value vs. internal card rate). | Stored as an independent Decimal128 valuation entry (`valuations.cardValue`) alongside `ownerRate` and `marketValue`. UI displays a neutral tooltip: *"Card Value is a client-defined property value. Confirm the intended basis before recording this amount."* |
| 2 | **Original 2-Page Loan Proposal Form** | The supplied `Loan Proposal Form.docx` is an explanatory guide, not the physical two-page visual layout itself. | Preserved all Page 1 and Page 2 fields and sections in exact order; printable Loan Proposal Form view is explicitly labeled as provisional pending receipt of the original PDF/hardcopy. |
| 3 | **RPT-01 to RPT-09 Definitions** | Pitch Deck mentions Phase 1 reports `RPT-01`, `RPT-02`, `RPT-03`, `RPT-04`, `RPT-08` and Phase 2 `RPT-05–07`, `RPT-09` without exact individual definitions. | Implemented a configurable `reportTemplates` registry with functional provisional templates (`Loan Proposal Form`, `Property Detail Form`, `Loan Proposal Summary`, `Linked Property Summary`, `Document Checklist Report`, `Recorded Property Valuation Summary`) mapped cleanly for later official code assignment. |
| 4 | **Approved PDF & Word Templates** | Official letterhead margins, signature blocks, and bank-specific formatting for PDF/DOCX exports. | Implemented clean RPRG Law Firm branded layouts; Property Detail print faithfully matches `RPRG Property Detail.pdf` landscape structure with automatic continuation pages. |
| 5 | **Final Role-Permission Matrix** | Exact granular permission boundaries for `SUPER_ADMIN`, `EDITOR`, and `VIEWER`. | Implemented deny-by-default RBAC with 28 granular permissions (`proposals.*`, `properties.*`, `documents.*`, `media.*`, `reports.*`, `users.*`, `masters.*`, `audit.read`, `versions.read`, `kyc.*`, `settings.manage`) configurable via the `roles` collection. |
| 6 | **Record-Level Access Policy** | Whether access should be firm-wide or restricted by branch, team, or assigned employee. | Implemented firm-wide internal access as a documented provisional policy, with `assignedTo` / `branchCode` scope hooks built into the authorization middleware. |
| 7 | **Mandatory vs. Optional Fields** | Which fields are strictly mandatory on final submission versus optional. | Draft saving allows incomplete records (`Draft` status). Final submission requires core identifiers (e.g., borrower name/mobile or property description/owner) configurable via validation settings; unknown fields default to `NOT_PROVIDED`. |
| 8 | **Approved Borrower Types** | Final taxonomy of borrower entities. | Seeded configurable `BORROWER_TYPE` master list: `Individual`, `Proprietorship`, `Partnership Firm`, `LLP`, `Company`, `Other`. |
| 9 | **Approved Proposal Status Transitions** | Exact internal workflow states and allowed transitions. | Seeded configurable `PROPOSAL_STATUS` master list: `Draft`, `Information Collection`, `Documents Pending`, `Information Complete`, `Closed`. Treated strictly as internal tracking statuses, never loan sanction/approval. |
| 10 | **ITR Year Classification** | Whether `2026–27`, `2025–26`, `2024–25` on the Loan Proposal form represent Financial Years (FY) or Assessment Years (AY). | Dynamic year array (`itrRecords`) storing `yearLabel`, `yearClassification` (`FINANCIAL_YEAR`, `ASSESSMENT_YEAR`, `NOT_CONFIRMED`), `status`, `remarks`, and attachments. Defaults to `NOT_CONFIRMED`. |
| 11 | **KYC Collection & Retention Policy** | Whether photocopies, originals, or e-KYC acknowledgements are stored and for how long. | Records four-state availability (`YES`, `NO`, `NOT_PROVIDED`, `PENDING`) + applicability flag + remarks + document attachment without asserting identity verification. |
| 12 | **Full Aadhaar Storage Authorization** | Whether legal/compliance permits storing full 12-digit Aadhaar numbers or only masked Aadhaar/VID. | Full Aadhaar entry/storage is disabled by default (`ALLOW_FULL_AADHAAR_STORAGE=false`); system stores masked last-4 format (`XXXX XXXX 9012`) and availability status unless explicitly enabled and authorized. |
| 13 | **Identity Document Reveal Permissions** | Which roles/users may reveal masked PAN/Aadhaar numbers and export them. | Separated `kyc.read_masked` from `kyc.reveal` and `kyc.search_pan`. Reveal requires explicit permission, recent MFA verification/step-up check, reason entry, and writes an immutable `REVEAL_KYC` audit log. |
| 14 | **Image & Document Size Limits** | Pitch deck fixes 50 images, 10 videos (500 MB max per video), but per-image and per-document size limits are unconfirmed. | Configurable via environment/system settings; provisional defaults: 20 MB per image, 25 MB per document, 500 MB per video. |
| 15 | **Supporting Document Requirements** | Exact mandatory checklist per loan type or bank. | Configurable `DOCUMENT_CATEGORY` master list with example categories (`Applicant Identification`, `PAN`, `Aadhaar`, `ITR`, `GST`, `Property Documents`, `Existing Loan Documents`, `Other`) without enforcing unapproved lender rules. |
| 16 | **Valuation Total vs. Rate-per-Unit** | Whether Owner Rate, Card Value, and Market Value are entered as total property amount or rate per extent unit (e.g., per acre/sq. yd). | Each valuation object stores `amount` (`Decimal128`), `currency` (`INR`), `basis` (`TOTAL` | `RATE_PER_UNIT` | `NOT_CONFIRMED`), `unit` (when rate per unit), `valuationDate`, and `sourceRemarks`. |
| 17 | **Final Geographic Master Data Source** | Authoritative Telangana/India State > District > Mandal/Taluq > Village dataset (e.g., LGD). | Seeded a clearly labeled sample Telangana development dataset (`Hyderabad`, `Rangareddy`, `Medchal-Malkajgiri`, `Sangareddy`, `Warangal`) manageable via Master Data admin. Does not claim completeness of Indian geography. |
| 18 | **Record Number Sequence Policy** | Whether `RPRG/LP/YYYY/NNNN` and `RPRG/PD/YYYY/NNNN` reset to `0001` each Asia/Kolkata calendar year or continue monotonically. | Implemented atomic `numberSequences` collection keyed by `(prefix, year)` in `Asia/Kolkata`, resetting annually per calendar year and supporting >4 digits (`10000+`) without collision. |
| 19 | **Backup Retention & RPO** | Exact Recovery Point Objective and backup retention duration. | Infrastructure designed for daily automated backups and RTO <= 4 hours; RPO and retention days remain configurable pending client sign-off. |
| 20 | **Audit Retention Policy** | Retention period and archival policy for `auditLogs` and `recordVersions`. | Append-only audit logs with no delete/edit APIs; retention policy documented for client compliance review. |
| 21 | **Production Cloud Budget** | AWS Mumbai instance sizing, S3 storage tiering, and Atlas cluster tier. | Terraform/Docker templates parameterize sizing for staging and production scaling. |
| 22 | **SMTP & Support Contact Details** | Production SMTP relay credentials and internal RPRG IT/legal support email/phone. | Configurable SMTP adapter; when SMTP is unconfigured, password reset tokens are handled via documented admin-assisted recovery / local dev logging (never exposed in production API responses). |
| 23 | **Production MongoDB Region** | Confirmation that the production MongoDB Atlas cluster is provisioned in AWS Mumbai (`ap-south-1`). | Supplied cluster hostname (`cluster0.oqc9hke.mongodb.net`) region must be verified in Atlas console before storing real client data to satisfy India residency requirements. |
| 24 | **Warranty & Maintenance Agreement** | Post-go-live Hypercare and 12-month warranty SLA terms. | Tracked as commercial/delivery milestone in `docs/ROADMAP.md`. |

---

## 2. Additional Implementation Fields (Beyond Original Paper Forms)

To support digital workflows, relational integrity, security, and search without altering original fields, the following implementation fields were added:

- **Common Metadata**: `_id`, `version` (optimistic locking), `createdBy`, `updatedBy`, `createdAt`, `updatedAt`, `deletedAt`, `deletedBy`, `deletionReason`.
- **Property Detail Additions**:
  - `propertyNumber` (`RPRG/PD/YYYY/NNNN`)
  - `propertyTypeId` (configurable Master Data)
  - `owners[].ownershipShare` (optional, explicitly marked additional field)
  - `parcels[].stateId` (required for State -> District -> Mandal -> Village hierarchy)
  - `parcels[].extentUnit` (`ACRES`, `GUNTAS`, `CENTS`, `SQ_YARDS`)
  - `parcels[].normalizedSurveyNumber` (for duplicate/search indexing)
  - `location` (GeoJSON `Point` `[longitude, latitude]`, optional)
  - `recordStatus` (`DRAFT`, `ACTIVE`)
  - `duplicateOverrideReason` (captured if user proceeds after duplicate warning)
- **Loan Proposal Additions**:
  - `proposalNumber` (`RPRG/LP/YYYY/NNNN`)
  - `borrowerTypeId` (configurable Master Data)
  - `parties[].role` (`APPLICANT`, `CO_APPLICANT`, `FIRM_COMPANY`, `PROMOTER`)
  - `kycRecords[].applicability` (`APPLICABLE`, `NOT_APPLICABLE`, `NOT_CONFIRMED`)
  - `itrRecords[].yearClassification` (`FINANCIAL_YEAR`, `ASSESSMENT_YEAR`, `NOT_CONFIRMED`)
  - `existingLoans[].loanCategory` (`EXISTING_OBLIGATION`, `PROPOSED_FACILITY`)
  - `status` (configurable internal tracking status)

---

## 3. Business Boundary Guardrails

RPRG Portal — ATFMS is strictly an **information management system**. It explicitly does **not**:
- Approve, sanction, or reject loans.
- Disburse funds or track EMI repayments / interest accounting.
- Calculate borrower eligibility or debt-service ratios automatically.
- Provide legal opinions, certify ownership, or issue official property valuations.

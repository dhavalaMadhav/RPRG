import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import { authenticator } from 'otplib';
import sharp from 'sharp';
import { startTestEnv, stopTestEnv, clearTestCollections } from './setup.js';
import { createApp } from '../src/app.js';
import { User, Role, ReportTemplate, Job, AuditLog, MediaFile } from '../src/models/index.js';
import { hashPassword } from '../src/security/authentication/password.js';
import { processSingleJob } from '../src/worker.js';
import { claimNextJob, completeJob } from '../src/services/job.service.js';
import { sanitizeSpreadsheetCell } from '../src/reports/excel/excelExporter.js';
import { PERMISSIONS, ROLES } from '../src/constants/index.js';

let app;

async function loginRole(email, role) {
  const password = 'TestPassword@2026!';
  const passwordHash = await hashPassword(password);
  const user = await User.create({
    fullName: `User ${role}`,
    email,
    normalizedEmail: email,
    role,
    passwordHash,
    isActive: true,
    isActivated: true,
    mfaEnrolled: false,
  });

  const agent = request.agent(app);
  const l = await agent.post('/api/v1/auth/login').send({ email, password });
  const setup = await agent
    .post('/api/v1/auth/mfa/setup')
    .send({ mfaChallengeToken: l.body.data.mfaChallengeToken });
  const code = authenticator.generate(setup.body.data.manualKey);
  const ver = await agent
    .post('/api/v1/auth/mfa/verify')
    .send({ mfaChallengeToken: l.body.data.mfaChallengeToken, code });
  return { userId: String(user._id), agent, csrf: ver.body.data.csrfToken, secret: setup.body.data.manualKey };
}

describe('RPRG Portal End-to-End Business, Security, Concurrency, Media & Reports', () => {
  beforeAll(async () => {
    await startTestEnv();
    app = createApp();
  });

  afterAll(async () => {
    await stopTestEnv();
  });

  beforeEach(async () => {
    await clearTestCollections();
  });

  it('executes full acceptance workflow: properties, proposals, M:N links, KYC reveal, media scan, reports, snapshots, 409 conflict, archive & dashboard', async () => {
    const admin = await loginRole('admin1@rprg-test.local', ROLES.SUPER_ADMIN);
    const editor = await loginRole('editor1@rprg-test.local', ROLES.EDITOR);

    // Grant kyc.reveal to SUPER_ADMIN for testing authorized reveal
    const adminRole = await Role.findOne({ name: ROLES.SUPER_ADMIN });
    await admin.agent
      .patch(`/api/v1/roles/${adminRole._id}`)
      .set('X-CSRF-Token', admin.csrf)
      .send({ permissions: [...adminRole.permissions, PERMISSIONS.KYC_REVEAL] });

    // 1. Save an incomplete property draft
    const draftRes = await editor.agent
      .post('/api/v1/properties')
      .set('X-CSRF-Token', editor.csrf)
      .send({ description: 'Incomplete Draft Parcel', recordStatus: 'DRAFT' });
    expect(draftRes.status).toBe(201);
    expect(draftRes.body.data.propertyNumber).toMatch(/^RPRG\/PD\/\d{4}\/\d{4}$/);

    // 2. Register Property 1 with 2 owners, 2 survey numbers, valuations, landmark, GeoJSON coordinates, multilingual text
    const prop1Res = await editor.agent
      .post('/api/v1/properties')
      .set('X-CSRF-Token', editor.csrf)
      .send({
        description: 'Mokila Agricultural Land — మోకిల భూమి',
        owners: [
          { name: 'Srikanth Reddy', mobile: '9848012345', fullAddressText: 'Mokila, Telangana' },
          { name: 'Anitha Reddi', mobile: '9848054321', fullAddressText: 'Banjara Hills, Hyderabad' },
        ],
        reference: { name: 'Ramesh Rao', mobile: '9700011111' },
        parcels: [
          { propertyDetails: 'Dry Land Part A', extent: '2.50', extentUnit: 'ACRES', surveyNumber: '125/2A', villageName: 'Mokila', mandalName: 'Shankarpally', districtName: 'Rangareddy' },
          { propertyDetails: 'Dry Land Part B', extent: '1.25', extentUnit: 'ACRES', surveyNumber: '125/2B', villageName: 'Mokila', mandalName: 'Shankarpally', districtName: 'Rangareddy' },
        ],
        titleDetails: 'Registered Sale Deed Doc No. 4512/2021',
        transactionType: 'SALE',
        thirdPartyAgreements: { status: 'NO' },
        courtCases: { status: 'PENDING' },
        valuations: {
          ownerRate: { amount: '12000000', basis: 'TOTAL' },
          cardValue: { amount: '8500000', basis: 'TOTAL' },
          marketValue: { amount: '10000000', basis: 'TOTAL' }, // ₹1 Cr initially
        },
        otherIssuesStatus: 'NOT_PROVIDED',
        generalNotes: 'Clear road access on 40ft road. తెలుగు గమనిక.',
        landmark: 'Near Mokila X Roads',
        location: { type: 'Point', coordinates: [78.185, 17.442] },
      });
    expect(prop1Res.status).toBe(201);
    const prop1 = prop1Res.body.data;
    expect(prop1.valuations.marketValue.amount).toBe('10000000');

    // Reject [0, 0] invalid GeoJSON coordinates
    const badLoc = await editor.agent
      .patch(`/api/v1/properties/${prop1.id}/location`)
      .set('X-CSRF-Token', editor.csrf)
      .send({ latitude: 0, longitude: 0 });
    expect(badLoc.status).toBe(422);

    // 3. Duplicate detection check finds Property 1
    const dupRes = await editor.agent
      .post('/api/v1/properties/duplicate-check')
      .set('X-CSRF-Token', editor.csrf)
      .send({
        parcels: [{ surveyNumber: '125/2A' }],
        owners: [{ name: 'Srikanth Reddy', mobile: '9848012345' }],
      });
    expect(dupRes.status).toBe(200);
    expect(dupRes.body.data.length).toBeGreaterThanOrEqual(1);
    expect(dupRes.body.data[0].property.id).toBe(prop1.id);

    // 4. Register Property 2
    const prop2Res = await editor.agent
      .post('/api/v1/properties')
      .set('X-CSRF-Token', editor.csrf)
      .send({
        description: 'Madhapur Commercial Site',
        owners: [{ name: 'Kavitha Sharma', mobile: '9849099999' }],
        parcels: [{ propertyDetails: 'Commercial Plot', extent: '600', extentUnit: 'SQ_YARDS', surveyNumber: '88/1' }],
        valuations: { marketValue: { amount: '25000000', basis: 'TOTAL' } },
      });
    expect(prop2Res.status).toBe(201);
    const prop2 = prop2Res.body.data;

    // 5. Upload valid PNG image to Property 1 -> verify not downloadable before scan -> run worker -> verify CLEAN + thumbnail
    const validPng = await sharp({
      create: { width: 120, height: 90, channels: 3, background: { r: 10, g: 110, b: 220 } },
    })
      .png()
      .toBuffer();

    const initImg = await editor.agent
      .post('/api/v1/uploads/initiate')
      .set('X-CSRF-Token', editor.csrf)
      .send({
        resourceType: 'PROPERTY',
        resourceId: prop1.id,
        kind: 'IMAGE',
        originalFileName: 'site_photo.png',
        mimeType: 'image/png',
        sizeBytes: validPng.length,
        totalParts: 1,
        caption: 'Front View',
      });
    expect(initImg.status).toBe(201);

    await editor.agent
      .post(`/api/v1/uploads/${initImg.body.data.uploadId}/parts?partNumber=1`)
      .set('X-CSRF-Token', editor.csrf)
      .set('Content-Type', 'application/octet-stream')
      .send(validPng);

    const compImg = await editor.agent
      .post(`/api/v1/uploads/${initImg.body.data.uploadId}/complete`)
      .set('X-CSRF-Token', editor.csrf)
      .send({});
    expect(compImg.status).toBe(202);

    // Must NOT be downloadable before CLEAN scan!
    const preScanDownload = await editor.agent.get(`/api/v1/media/${initImg.body.data.recordId}/access`);
    expect(preScanDownload.status).toBe(403);

    // Fail-closed test when ClamAV unavailable
    const job1 = await claimNextJob('test-worker');
    await expect(processSingleJob(job1)).rejects.toThrow();

    // Run with simulated clean scanner callback (simulating healthy clamd)
    await processSingleJob(job1, { scannerOverride: async () => ({ isInfected: false, viruses: [] }) });
    await completeJob(job1._id, { status: 'CLEAN' });

    const cleanAccess = await editor.agent.get(`/api/v1/media/${initImg.body.data.recordId}/access?variant=thumbnail`);
    expect(cleanAccess.status).toBe(200);
    expect(cleanAccess.headers['content-type']).toBe('image/webp');

    // MIME spoofing rejected by magic bytes
    const spoofedInit = await editor.agent
      .post('/api/v1/uploads/initiate')
      .set('X-CSRF-Token', editor.csrf)
      .send({
        resourceType: 'PROPERTY',
        resourceId: prop1.id,
        kind: 'IMAGE',
        originalFileName: 'evil.png',
        mimeType: 'image/png',
        sizeBytes: 20,
        totalParts: 1,
      });
    await editor.agent
      .post(`/api/v1/uploads/${spoofedInit.body.data.uploadId}/parts?partNumber=1`)
      .set('X-CSRF-Token', editor.csrf)
      .set('Content-Type', 'application/octet-stream')
      .send(Buffer.from('#!/bin/sh\necho bad'));
    await editor.agent
      .post(`/api/v1/uploads/${spoofedInit.body.data.uploadId}/complete`)
      .set('X-CSRF-Token', editor.csrf)
      .send({});
    const spoofJob = await claimNextJob('test-worker-2');
    const spoofRes = await processSingleJob(spoofJob, { scannerOverride: async () => ({ isInfected: false }) });
    expect(spoofRes.status).toBe('FAILED');
    await completeJob(spoofJob._id, spoofRes);

    // Enforce 50-image property limit
    await MediaFile.insertMany(
      Array.from({ length: 49 }, (_, idx) => ({
        resourceType: 'PROPERTY',
        resourceId: prop1.id,
        mediaType: 'IMAGE',
        originalFileName: `dummy_${idx}.png`,
        storageKey: `dummy/${idx}.png`,
        declaredMimeType: 'image/png',
        sizeBytes: 100,
        status: 'CLEAN',
        uploadedBy: admin.userId,
      }))
    );
    const overQuota = await editor.agent
      .post('/api/v1/uploads/initiate')
      .set('X-CSRF-Token', editor.csrf)
      .send({
        resourceType: 'PROPERTY',
        resourceId: prop1.id,
        kind: 'IMAGE',
        originalFileName: '51st.png',
        mimeType: 'image/png',
        sizeBytes: 100,
      });
    expect(overQuota.status).toBe(422);

    // 6. Create Loan Proposal 1 linked to BOTH Property 1 and Property 2, with KYC PAN, ITR, GST, Existing Loans
    const fakePan = 'ABCDE1234F'; // Fictional format for testing encryption/masking only
    const lp1Res = await editor.agent
      .post('/api/v1/proposals')
      .set('X-CSRF-Token', editor.csrf)
      .send({
        borrower: { name: 'Venkat Reddi', mobile: '9989011223', fullAddressText: 'Madhapur, Hyderabad' },
        reference: { name: 'Suresh Verma', mobile: '9666022334' },
        additionalParties: [{ role: 'CO_APPLICANT', name: 'Lakshmi Reddi', mobile: '9989011224' }],
        kycRecords: [
          {
            partyRole: 'APPLICANT',
            partyLabel: 'Applicant',
            panStatus: 'YES',
            panNumber: fakePan,
            aadhaarStatus: 'YES',
            aadhaarNumber: '9012',
          },
        ],
        itrRecords: [
          { partyRole: 'APPLICANT', partyLabel: 'Applicant', yearLabel: '2026-27', status: 'PENDING', yearClassification: 'FINANCIAL_YEAR' },
          { partyRole: 'APPLICANT', partyLabel: 'Applicant', yearLabel: '2025-26', status: 'YES', yearClassification: 'FINANCIAL_YEAR' },
          { partyRole: 'APPLICANT', partyLabel: 'Applicant', yearLabel: '2023-24', status: 'YES', yearClassification: 'FINANCIAL_YEAR' },
        ],
        gstRecords: [{ applicability: 'APPLICABLE', registrationStatus: 'YES', gstin: '36ABCDE1234F1Z5' }],
        loanTypeLabel: 'Project Funding',
        requestedLoanAmount: '15000000',
        existingLoans: [
          { loanNature: 'Term Loan', loanAmount: '3000000', emi: null, bankName: 'SBI' },
        ],
        promoterBorrowerDetails: 'Promoter has 15 years of industrial manufacturing experience. हिन्दी विवरण।',
        natureOfLoanNarrative: 'Expansion of warehouse facility in Rangareddy.',
        propertyIds: [prop1.id, prop2.id],
      });
    expect(lp1Res.status).toBe(201);
    const lp1 = lp1Res.body.data;
    expect(lp1.proposalNumber).toMatch(/^RPRG\/LP\/\d{4}\/\d{4}$/);

    // Verify NO plaintext PAN in normal API response!
    expect(JSON.stringify(lp1)).not.toContain(fakePan);
    expect(lp1.kycRecords[0].panMasked).toBe('******234F');
    expect(lp1.existingLoans[0].emiStatus).toBe('TO_BE_CONFIRMED_BY_LENDER');

    // Authorized blind-index PAN search works
    const panSearch = await editor.agent
      .post('/api/v1/kyc/search-pan')
      .set('X-CSRF-Token', editor.csrf)
      .send({ pan: fakePan });
    expect(panSearch.status).toBe(200);
    expect(panSearch.body.data.length).toBe(1);

    // Authorized step-up MFA reveal works & writes REVEAL_KYC audit log
    const stepUpCode = authenticator.generate(admin.secret);
    await admin.agent
      .post('/api/v1/auth/mfa/step-up')
      .set('X-CSRF-Token', admin.csrf)
      .send({ code: stepUpCode });

    const revealRes = await admin.agent
      .post(`/api/v1/kyc/${lp1.kycRecords[0]._id}/reveal`)
      .set('X-CSRF-Token', admin.csrf)
      .send({ proposalId: lp1.id, field: 'PAN', reason: 'Lender verification audit check' });
    expect(revealRes.status).toBe(200);
    expect(revealRes.body.data.value).toBe(fakePan);

    const revealAudit = await AuditLog.findOne({ action: 'REVEAL_KYC', resourceId: lp1.id });
    expect(revealAudit).toBeTruthy();

    // 7. Create Loan Proposal 2 also linked to Property 1 (M:N verification)
    const lp2Res = await editor.agent
      .post('/api/v1/proposals')
      .set('X-CSRF-Token', editor.csrf)
      .send({
        borrower: { name: 'Second Borrower', mobile: '9989099988' },
        requestedLoanAmount: '8000000',
        propertyIds: [prop1.id],
      });
    expect(lp2Res.status).toBe(201);
    const lp2 = lp2Res.body.data;

    // Duplicate active link prevented with 409
    const dupLink = await editor.agent
      .post(`/api/v1/proposals/${lp2.id}/properties`)
      .set('X-CSRF-Token', editor.csrf)
      .send({ propertyId: prop1.id });
    expect(dupLink.status).toBe(409);

    // Verify Property 1 shows both proposals
    const prop1Full = await editor.agent.get(`/api/v1/properties/${prop1.id}`);
    expect(prop1Full.body.data.linkedProposals.length).toBe(2);

    // 8. Global fuzzy search: "Reddy" finds "Reddi"
    const searchRes = await editor.agent
      .post('/api/v1/search')
      .set('X-CSRF-Token', editor.csrf)
      .send({ query: 'Reddy' });
    expect(searchRes.status).toBe(200);
    expect(searchRes.body.data.proposals.some((p) => p.id === lp1.id)).toBe(true);
    expect(searchRes.body.data.properties.some((p) => p.id === prop1.id)).toBe(true);

    // 9. Generate immutable Property Detail PDF & Word BEFORE market value change
    const propTemplate = await ReportTemplate.findOne({ code: 'PROV_PROPERTY_FORM' });
    const pdfSnapRes = await editor.agent
      .post('/api/v1/reports/generate')
      .set('X-CSRF-Token', editor.csrf)
      .send({
        templateId: String(propTemplate._id),
        resourceType: 'PROPERTY',
        resourceId: prop1.id,
        format: 'PDF',
        language: 'te',
      });
    expect(pdfSnapRes.status).toBe(201);
    const pdfSnap = pdfSnapRes.body.data;
    expect(pdfSnap.status).toBe('READY');
    expect(pdfSnap.snapshotData.valuations.marketValue).toContain('1,00,00,000');

    const pdfDl = await editor.agent.get(`/api/v1/reports/${pdfSnap._id}/download`);
    expect(pdfDl.status).toBe(200);
    expect(pdfDl.headers['content-type']).toBe('application/pdf');

    const docxSnapRes = await editor.agent
      .post('/api/v1/reports/generate')
      .set('X-CSRF-Token', editor.csrf)
      .send({
        templateId: String(propTemplate._id),
        resourceType: 'PROPERTY',
        resourceId: prop1.id,
        format: 'DOCX',
        language: 'hi',
      });
    expect(docxSnapRes.status).toBe(201);

    // Excel & CSV export + formula injection guard
    expect(sanitizeSpreadsheetCell('=CMD("calc")')).toBe("'=CMD(\"calc\")");
    const xlsxRes = await admin.agent
      .post('/api/v1/exports')
      .set('X-CSRF-Token', admin.csrf)
      .send({ type: 'ALL', format: 'XLSX' });
    expect(xlsxRes.status).toBe(200);

    // 10. Update Property 1 market value from ₹1 Cr to ₹1.2 Cr
    const updateProp1 = await editor.agent
      .patch(`/api/v1/properties/${prop1.id}`)
      .set('X-CSRF-Token', editor.csrf)
      .send({
        version: prop1.version,
        valuations: {
          ownerRate: { amount: '12000000', basis: 'TOTAL' },
          cardValue: { amount: '8500000', basis: 'TOTAL' },
          marketValue: { amount: '12000000', basis: 'TOTAL' },
        },
        changeSummary: 'Market value revised to 1.2 Cr',
      });
    expect(updateProp1.status).toBe(200);
    expect(updateProp1.body.data.version).toBe(2);

    // Simultaneous edit conflict using stale version 1 returns HTTP 409
    const conflictRes = await editor.agent
      .patch(`/api/v1/properties/${prop1.id}`)
      .set('X-CSRF-Token', editor.csrf)
      .send({ version: 1, description: 'Stale overwrite attempt' });
    expect(conflictRes.status).toBe(409);
    expect(conflictRes.body.error.code).toBe('VERSION_CONFLICT');
    expect(conflictRes.body.currentVersion).toBe(2);

    // Both live proposal views reflect updated ₹1.2 Cr market value
    const lp1After = await editor.agent.get(`/api/v1/proposals/${lp1.id}`);
    const lp2After = await editor.agent.get(`/api/v1/proposals/${lp2.id}`);
    expect(lp1After.body.data.linkedProperties.find((x) => x.property.id === prop1.id).property.valuations.marketValue.amount).toBe('12000000');
    expect(lp2After.body.data.linkedProperties.find((x) => x.property.id === prop1.id).property.valuations.marketValue.amount).toBe('12000000');

    // Previously issued report snapshot STILL retains ₹1,00,00,000!
    const oldSnap = await editor.agent.get(`/api/v1/reports/${pdfSnap._id}`);
    expect(oldSnap.body.data.snapshotData.valuations.marketValue).toContain('1,00,00,000');

    // 11. MongoDB operator injection rejected
    const nosqlRes = await editor.agent
      .post('/api/v1/search')
      .set('X-CSRF-Token', editor.csrf)
      .send({ query: { $gt: '' } });
    expect(nosqlRes.status).toBe(400);

    // 12. Archiving Property 1 blocked while linked to active proposals
    const blockedArchive = await admin.agent
      .delete(`/api/v1/properties/${prop1.id}`)
      .set('X-CSRF-Token', admin.csrf)
      .send({ reason: 'Test archive' });
    expect(blockedArchive.status).toBe(409);

    // Unlink Property 2 from LP1 (does NOT delete Property 2!), then archive Property 2, verify hidden, then restore
    await editor.agent
      .delete(`/api/v1/proposals/${lp1.id}/properties/${prop2.id}`)
      .set('X-CSRF-Token', editor.csrf);
    const prop2Check = await editor.agent.get(`/api/v1/properties/${prop2.id}`);
    expect(prop2Check.status).toBe(200);

    const archProp2 = await admin.agent
      .delete(`/api/v1/properties/${prop2.id}`)
      .set('X-CSRF-Token', admin.csrf)
      .send({ reason: 'Closing test parcel' });
    expect(archProp2.status).toBe(200);

    const prop2Missing = await editor.agent.get(`/api/v1/properties/${prop2.id}`);
    expect(prop2Missing.status).toBe(404);

    const restoreProp2 = await admin.agent
      .post(`/api/v1/properties/${prop2.id}/restore`)
      .set('X-CSRF-Token', admin.csrf);
    expect(restoreProp2.status).toBe(200);

    // 13. Concurrent numbering collision test
    const concurrentProps = await Promise.all(
      Array.from({ length: 5 }, (_, idx) =>
        editor.agent
          .post('/api/v1/properties')
          .set('X-CSRF-Token', editor.csrf)
          .send({ description: `Concurrent Prop ${idx}`, recordStatus: 'DRAFT' })
      )
    );
    const nums = new Set(concurrentProps.map((r) => r.body.data.propertyNumber));
    expect(nums.size).toBe(5);

    // 14. Live Dashboard aggregations reflect actual persisted records
    const dashRes = await editor.agent.get('/api/v1/dashboard/summary');
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.data.metrics.totalProposals).toBe(2);
    expect(dashRes.body.data.metrics.registeredProperties).toBe(8);
  });
});

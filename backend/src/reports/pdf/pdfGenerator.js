import fs from 'fs';
import puppeteer from 'puppeteer-core';
import chromium from '@sparticuz/chromium';
import { getLabels } from '../i18n/labels.js';
import { formatIndianDate } from '../../utils/date.js';
import { ServiceUnavailableError } from '../../utils/errors.js';

function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function humanStatus(val) {
  if (!val) return '';
  const map = {
    YES: 'Yes',
    NO: 'No',
    PENDING: 'Pending',
    NOT_PROVIDED: 'Not provided',
    NOT_CONFIRMED: 'Not confirmed',
    APPLICABLE: 'Applicable',
    NOT_APPLICABLE: 'N/A',
    SALE: 'Sale',
    DEVELOPMENT: 'Development',
    OTHERS: 'Others',
  };
  return map[val] || String(val);
}

function findBrowserExecutable() {
  const candidates = [
    process.env.PUPPETEER_EXECUTABLE_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ].filter(Boolean);

  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

const COMMON_STYLES = `
  @page {
    size: A4 landscape;
    margin: 9mm 11mm 11mm 11mm;
  }
  * { box-sizing: border-box; }
  body {
    font-family: Arial, 'Segoe UI', 'Noto Sans', 'Noto Sans Telugu', 'Noto Sans Devanagari', sans-serif;
    color: #000000;
    font-size: 11px;
    line-height: 1.35;
    margin: 0;
    background: #FFFFFF;
  }
  .sheet-page {
    width: 100%;
    background: #FFFFFF;
  }
  @media screen {
    body {
      background: #E5E7EB;
      padding: 16px;
    }
    .sheet-page {
      max-width: 1060px;
      margin: 0 auto 18px auto;
      padding: 20px 24px;
      border: 1px solid #D1D5DB;
      box-shadow: 0 2px 10px rgba(0, 0, 0, 0.10);
    }
  }
  @media print {
    body {
      background: #FFFFFF;
      padding: 0;
    }
    .sheet-page {
      max-width: none;
      margin: 0;
      padding: 0;
      border: none;
      box-shadow: none;
    }
  }
  .page-break {
    page-break-before: always;
    break-before: page;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
  }
  th, td {
    border: 1px solid #000000;
    padding: 4px 7px;
    vertical-align: top;
    word-wrap: break-word;
    background: #FFFFFF;
    color: #000000;
  }
  th {
    font-weight: 600;
    text-align: left;
  }
  .th-center {
    text-align: center;
    vertical-align: middle;
  }
  .nested-table {
    width: 100%;
    border-collapse: collapse;
    table-layout: fixed;
  }
  .nested-table th,
  .nested-table td {
    border: 1px solid #000000;
    padding: 4px 6px;
  }
  .nested-table thead tr:first-child th,
  .nested-table > tbody > tr:first-child td {
    border-top: none;
  }
  .nested-table tbody tr:last-child td {
    border-bottom: none;
  }
  .nested-table th:first-child,
  .nested-table td:first-child {
    border-left: none;
  }
  .nested-table th:last-child,
  .nested-table td:last-child {
    border-right: none;
  }
  .top-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-bottom: 6px;
  }
  .top-header-left {
    width: 28%;
    font-size: 11px;
    font-weight: 600;
  }
  .top-header-center {
    width: 44%;
    text-align: center;
  }
  .firm-name {
    font-size: 14px;
    font-weight: 700;
    letter-spacing: 0.03em;
  }
  .form-subtitle {
    font-size: 12px;
    font-weight: 700;
    margin-top: 2px;
  }
  .top-header-right {
    width: 28%;
    text-align: right;
    font-size: 11px;
    font-weight: 600;
  }
  .inline-underline {
    display: inline-block;
    min-width: 120px;
    border-bottom: 1px solid #000000;
    text-align: left;
    padding: 0 4px 1px 4px;
    font-weight: 400;
  }
  .ruled-line {
    border-bottom: 1px solid #000000;
    min-height: 18px;
    padding: 2px 2px 1px 2px;
    font-size: 11px;
  }
  .field-line-row {
    display: flex;
    align-items: flex-end;
    gap: 6px;
    margin-top: 4px;
  }
  .field-line-label {
    white-space: nowrap;
    font-weight: 600;
    font-size: 11px;
  }
  .field-line-fill {
    flex: 1;
    border-bottom: 1px solid #000000;
    min-height: 15px;
    padding: 0 3px;
  }
  .footer-note {
    margin-top: 6px;
    font-size: 8.5px;
    color: #444444;
    display: flex;
    justify-content: space-between;
    gap: 12px;
  }
  .photo-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 8px;
    margin-top: 8px;
  }
  .photo-card {
    border: 1px solid #000000;
    padding: 4px;
  }
  .photo-card img {
    width: 100%;
    height: 130px;
    object-fit: cover;
    display: block;
  }
  .photo-caption {
    font-size: 9.5px;
    color: #333333;
    margin-top: 3px;
  }
`;

function renderRuledLines(lines = [], totalLines = 4) {
  const out = [];
  for (let i = 0; i < totalLines; i++) {
    out.push(`<div class="ruled-line">${escapeHtml(lines[i] || '')}</div>`);
  }
  return out.join('');
}

function renderPropertyFormHtml({ snapshotData, language, reportNumber, generatedAt, generatedByName }) {
  const L = getLabels(language);
  const d = snapshotData;
  const primaryOwner = d.owners?.[0] || {};
  const extraOwners = (d.owners || []).slice(1);
  const parcels = d.parcels?.length ? d.parcels : [{}];

  const ownerLines = [
    primaryOwner.name && primaryOwner.name !== 'Not provided' ? primaryOwner.name : '',
    primaryOwner.mobile || '',
    primaryOwner.email || '',
    primaryOwner.address || '',
  ].filter(Boolean);

  const refLines = [
    d.reference?.name && d.reference.name !== 'Not provided' ? d.reference.name : '',
    d.reference?.mobile || '',
    d.reference?.email || '',
    d.reference?.address || '',
  ].filter(Boolean);

  const parcelRows = parcels
    .map(
      (p) => `
    <tr>
      <td style="min-height:28px; height:28px;">${escapeHtml(p.propertyDetails)}</td>
      <td>${escapeHtml(p.extent === 'Not provided' ? '' : p.extent)}</td>
      <td>${escapeHtml(p.surveyNumber)}</td>
      <td>${escapeHtml(p.village)}</td>
      <td>${escapeHtml(p.mandal)}</td>
      <td>${escapeHtml(p.district)}</td>
    </tr>`
    )
    .join('');

  const otherIssuesText = [
    d.otherIssuesStatus && d.otherIssuesStatus !== 'NOT_PROVIDED' ? humanStatus(d.otherIssuesStatus) : '',
    d.otherIssues && d.otherIssues !== 'Not provided' ? d.otherIssues : '',
  ]
    .filter(Boolean)
    .join(' — ');

  const extraSection =
    extraOwners.length > 0 ||
    d.thirdPartyAgreements?.entries?.length > 0 ||
    d.courtCases?.entries?.length > 0 ||
    d.photos?.length > 0 ||
    d.coordinates
      ? `
    <div class="page-break"></div>
    <div class="sheet-page">
      <div class="top-header">
        <div class="top-header-left" style="font-weight:400; color:#444;">${escapeHtml(d.propertyNumber)} — Continuation</div>
        <div class="top-header-center"><div class="firm-name">${escapeHtml(L.firmTitle)}</div></div>
        <div class="top-header-right">${escapeHtml(L.date)} : <span class="inline-underline">${escapeHtml(d.propertyDate)}</span></div>
      </div>
      ${
        extraOwners.length > 0
          ? `<h4 style="margin:8px 0 4px 0; font-size:11px;">Additional Owners</h4>
          <table><thead><tr><th>Name</th><th>Mobile</th><th>Email</th><th>Address</th></tr></thead><tbody>
          ${extraOwners
            .map(
              (o) =>
                `<tr><td>${escapeHtml(o.name)}</td><td>${escapeHtml(o.mobile)}</td><td>${escapeHtml(o.email)}</td><td>${escapeHtml(o.address)}</td></tr>`
            )
            .join('')}
          </tbody></table>`
          : ''
      }
      ${
        d.thirdPartyAgreements?.entries?.length > 0
          ? `<h4 style="margin:8px 0 4px 0; font-size:11px;">${escapeHtml(L.thirdPartyAgreements)} Details</h4>
          <table><thead><tr><th>Other Party</th><th>Description</th><th>Ref No.</th><th>Remarks</th></tr></thead><tbody>
          ${d.thirdPartyAgreements.entries
            .map(
              (e) =>
                `<tr><td>${escapeHtml(e.otherPartyName)}</td><td>${escapeHtml(e.agreementDescription)}</td><td>${escapeHtml(e.referenceNumber)}</td><td>${escapeHtml(e.remarks)}</td></tr>`
            )
            .join('')}
          </tbody></table>`
          : ''
      }
      ${
        d.courtCases?.entries?.length > 0
          ? `<h4 style="margin:8px 0 4px 0; font-size:11px;">${escapeHtml(L.courtCases)} Details</h4>
          <table><thead><tr><th>Case No.</th><th>Court</th><th>Status</th><th>Description</th></tr></thead><tbody>
          ${d.courtCases.entries
            .map(
              (e) =>
                `<tr><td>${escapeHtml(e.caseNumber)}</td><td>${escapeHtml(e.courtName)}</td><td>${escapeHtml(e.recordedCaseStatus)}</td><td>${escapeHtml(e.caseDescription)}</td></tr>`
            )
            .join('')}
          </tbody></table>`
          : ''
      }
      ${
        d.coordinates
          ? `<p style="margin-top:8px;"><strong>Geo Coordinates:</strong> ${d.coordinates.latitude}, ${d.coordinates.longitude}</p>`
          : ''
      }
      ${
        d.photos?.length > 0
          ? `<h4 style="margin:8px 0 4px 0; font-size:11px;">Property Photographs</h4>
          <div class="photo-grid">
            ${d.photos
              .map(
                (ph) => `
              <div class="photo-card">
                <img src="${ph.dataUri}" alt="${escapeHtml(ph.caption)}" />
                <div class="photo-caption">${escapeHtml(ph.caption)}</div>
              </div>`
              )
              .join('')}
          </div>`
          : ''
      }
      <div class="footer-note">
        <span>${escapeHtml(reportNumber)}</span>
        <span>Generated: ${escapeHtml(formatIndianDate(generatedAt, { includeTime: true }))} by ${escapeHtml(generatedByName)}</span>
      </div>
    </div>`
      : '';

  return `<!DOCTYPE html>
  <html>
  <head><meta charset="utf-8" /><style>${COMMON_STYLES}</style></head>
  <body>
    <div class="sheet-page">
      <div class="top-header">
        <div class="top-header-left" style="font-size:10px; font-weight:400; color:#444;">${escapeHtml(d.propertyNumber)}</div>
        <div class="top-header-center">
          <div class="firm-name">${escapeHtml(L.firmTitle)}</div>
        </div>
        <div class="top-header-right">${escapeHtml(L.date)} : <span class="inline-underline">${escapeHtml(d.propertyDate)}</span></div>
      </div>

      <table style="border: 1px solid #000000;">
        <tbody>
          <tr>
            <td style="width:50%; padding:4px 8px 8px 8px; border-right: 3px double #000000;">
              <div style="font-weight:600; margin-bottom:2px;">${escapeHtml(L.ownerBlock)}</div>
              ${renderRuledLines(ownerLines, 4)}
              ${extraOwners.length > 0 ? `<div style="margin-top:3px; font-size:9px; color:#444;">+ ${extraOwners.length} additional owner(s) on continuation page</div>` : ''}
            </td>
            <td style="width:50%; padding:4px 8px 8px 8px;">
              <div style="font-weight:600; margin-bottom:2px;">${escapeHtml(L.referenceBlock)}</div>
              ${renderRuledLines(refLines, 4)}
            </td>
          </tr>
        </tbody>
      </table>

      <table style="margin-top: 4px;">
        <colgroup>
          <col style="width:22%;" />
          <col style="width:15%;" />
          <col style="width:14%;" />
          <col style="width:17%;" />
          <col style="width:16%;" />
          <col style="width:16%;" />
        </colgroup>
        <thead>
          <tr>
            <th class="th-center">${escapeHtml(L.propertyDetails)}</th>
            <th class="th-center">${escapeHtml(L.extent)}</th>
            <th class="th-center">${escapeHtml(L.surveyNo)}</th>
            <th class="th-center">${escapeHtml(L.village)}</th>
            <th class="th-center">${escapeHtml(L.mandal)}</th>
            <th class="th-center">${escapeHtml(L.district)}</th>
          </tr>
        </thead>
        <tbody>
          ${parcelRows}
          <tr>
            <th class="th-center">${escapeHtml(L.title)}</th>
            <td colspan="5" style="min-height:26px;">${escapeHtml(d.titleDetails === 'Not provided' ? '' : d.titleDetails)}</td>
          </tr>
          <tr>
            <th>${escapeHtml(L.saleDevOthers)}</th>
            <td>${escapeHtml(d.transactionType === 'Not provided' ? '' : humanStatus(d.transactionType))}</td>
            <td colspan="4" rowspan="8" style="padding:6px 8px;">
              <div style="font-weight:600; margin-bottom:6px;">${escapeHtml(L.generalNotes)}</div>
              <div style="white-space:pre-wrap;">${escapeHtml(d.generalNotes || '')}</div>
            </td>
          </tr>
          <tr>
            <th>${escapeHtml(L.natureOfLandUse)}</th>
            <td>${escapeHtml(d.landUse === 'Not provided' ? '' : d.landUse)}</td>
          </tr>
          <tr>
            <th>${escapeHtml(L.thirdPartyAgreements)}</th>
            <td>${escapeHtml(humanStatus(d.thirdPartyAgreements?.status))}</td>
          </tr>
          <tr>
            <th>${escapeHtml(L.courtCases)}</th>
            <td>${escapeHtml(humanStatus(d.courtCases?.status))}</td>
          </tr>
          <tr>
            <th>${escapeHtml(L.ownerRate)}</th>
            <td>${escapeHtml(d.valuations?.ownerRate === 'Not provided' ? '' : d.valuations?.ownerRate)}</td>
          </tr>
          <tr>
            <th>${escapeHtml(L.cardValue)}</th>
            <td>${escapeHtml(d.valuations?.cardValue === 'Not provided' ? '' : d.valuations?.cardValue)}</td>
          </tr>
          <tr>
            <th>${escapeHtml(L.marketValue)}</th>
            <td>${escapeHtml(d.valuations?.marketValue === 'Not provided' ? '' : d.valuations?.marketValue)}</td>
          </tr>
          <tr>
            <th>${escapeHtml(L.anyOtherIssues)}</th>
            <td>${escapeHtml(otherIssuesText)}</td>
          </tr>
          <tr>
            <td colspan="6" style="padding:5px 7px; font-weight:600;">
              ${escapeHtml(L.landmark)}${d.landmark && d.landmark !== 'Not provided' ? ` : <span style="font-weight:400;">${escapeHtml(d.landmark)}</span>` : ''}
            </td>
          </tr>
        </tbody>
      </table>

      <div class="footer-note">
        <span>${escapeHtml(L.disclaimer)}</span>
        <span>${escapeHtml(reportNumber)} · ${escapeHtml(formatIndianDate(generatedAt, { includeTime: true }))}</span>
      </div>
    </div>
    ${extraSection}
  </body>
  </html>`;
}

function renderProposalHtml({ snapshotData, language, reportNumber, generatedAt, generatedByName }) {
  const L = getLabels(language);
  const d = snapshotData;

  const kycDefaults = [
    { partyRole: 'APPLICANT', partyLabel: 'Applicant' },
    { partyRole: 'CO_APPLICANT', partyLabel: 'Co-applicant' },
    { partyRole: 'FIRM_COMPANY', partyLabel: 'Firm / company' },
  ];
  const kycList = d.kycRecords?.length ? d.kycRecords : kycDefaults;
  const kycRowsHtml = [];
  const kycTotalRows = Math.max(4, kycList.length);
  for (let i = 0; i < kycTotalRows; i++) {
    const k = kycList[i];
    if (k) {
      const panText =
        k.panStatus && k.panStatus !== 'NOT_PROVIDED'
          ? `${humanStatus(k.panStatus)}${k.panMasked ? ` (${k.panMasked})` : ''}`
          : '';
      const aadhaarText =
        k.partyRole === 'FIRM_COMPANY'
          ? ''
          : k.aadhaarStatus && k.aadhaarStatus !== 'NOT_PROVIDED'
            ? `${humanStatus(k.aadhaarStatus)}${k.aadhaarMasked ? ` (${k.aadhaarMasked})` : ''}`
            : '';
      kycRowsHtml.push(`
        <tr>
          <td style="text-align:center;">${i + 1}.</td>
          <td>${escapeHtml(k.partyLabel)}</td>
          <td>${escapeHtml(panText)}</td>
          <td>${escapeHtml(aadhaarText)}</td>
        </tr>`);
    } else {
      kycRowsHtml.push(`
        <tr>
          <td style="height:20px;">&nbsp;</td>
          <td>&nbsp;</td>
          <td>&nbsp;</td>
          <td>&nbsp;</td>
        </tr>`);
    }
  }

  // Pivot flat itrRecords into matrix rows matching Page 1
  const itrYearsRaw = [...new Set((d.itrRecords || []).map((r) => r.yearLabel).filter(Boolean))];
  const itrYears = itrYearsRaw.length > 0 ? itrYearsRaw : ['2026-27', '2025-26', '2024-25'];
  const itrParties = [];
  const seenParty = new Set();
  for (const r of d.itrRecords || []) {
    const key = `${r.partyRole}::${r.partyLabel}`;
    if (!seenParty.has(key)) {
      seenParty.add(key);
      itrParties.push({ partyRole: r.partyRole, partyLabel: r.partyLabel });
    }
  }
  const itrPartyRows = itrParties.length > 0 ? itrParties : kycDefaults;
  const itrTotalRows = Math.max(4, itrPartyRows.length);
  const itrColWidth = Math.floor(60 / itrYears.length);

  const itrRowsHtml = [];
  for (let i = 0; i < itrTotalRows; i++) {
    const p = itrPartyRows[i];
    if (p) {
      const cells = itrYears
        .map((yr) => {
          const match = (d.itrRecords || []).find(
            (r) => r.partyRole === p.partyRole && r.partyLabel === p.partyLabel && r.yearLabel === yr
          );
          const st = match?.status && match.status !== 'NOT_PROVIDED' ? humanStatus(match.status) : '';
          return `<td>${escapeHtml(st)}</td>`;
        })
        .join('');
      itrRowsHtml.push(`
        <tr>
          <td style="text-align:center;">${i + 1}.</td>
          <td>${escapeHtml(p.partyLabel)}</td>
          ${cells}
        </tr>`);
    } else {
      const emptyCells = itrYears.map(() => '<td>&nbsp;</td>').join('');
      itrRowsHtml.push(`
        <tr>
          <td style="height:20px;">&nbsp;</td>
          <td>&nbsp;</td>
          ${emptyCells}
        </tr>`);
    }
  }

  const loanList = d.existingLoans || [];
  const loanTotalRows = Math.max(4, loanList.length);
  const loanRowsHtml = [];
  for (let i = 0; i < loanTotalRows; i++) {
    const l = loanList[i];
    if (l) {
      loanRowsHtml.push(`
        <tr>
          <td>${escapeHtml(l.loanNature)}</td>
          <td>${escapeHtml(l.loanAmount === 'Not provided' ? '' : l.loanAmount)}</td>
          <td>${escapeHtml(l.emi === 'To be confirmed by lender' ? 'TBC' : l.emi)}</td>
          <td>${escapeHtml(l.bankName === 'Not specified' ? '' : l.bankName)}</td>
          <td>${escapeHtml(l.remarks)}</td>
        </tr>`);
    } else {
      loanRowsHtml.push(`
        <tr>
          <td style="height:24px;">&nbsp;</td>
          <td>&nbsp;</td>
          <td>&nbsp;</td>
          <td>&nbsp;</td>
          <td>&nbsp;</td>
        </tr>`);
    }
  }

  const propLines = (d.linkedProperties || []).map((p) =>
    [p.propertyNumber, p.description, p.parcelsSummary].filter(Boolean).join(' — ')
  );
  const cardValues = (d.linkedProperties || [])
    .map((p) => (p.cardValue && p.cardValue !== 'Not provided' ? `${p.propertyNumber}: ${p.cardValue}` : ''))
    .filter(Boolean)
    .join('; ');
  const marketValues = (d.linkedProperties || [])
    .map((p) => (p.marketValue && p.marketValue !== 'Not provided' ? `${p.propertyNumber}: ${p.marketValue}` : ''))
    .filter(Boolean)
    .join('; ');

  const gstSummary = (d.gstRecords || [])
    .map((g) => {
      const parts = [];
      if (g.applicability && g.applicability !== 'NOT_CONFIRMED') parts.push(humanStatus(g.applicability));
      if (g.registrationStatus && g.registrationStatus !== 'NOT_PROVIDED') parts.push(humanStatus(g.registrationStatus));
      if (g.gstin) parts.push(`GSTIN: ${g.gstin}`);
      if (g.registeredBusinessName) parts.push(g.registeredBusinessName);
      if (g.remarks) parts.push(g.remarks);
      return parts.join(' | ');
    })
    .filter(Boolean)
    .join('; ');

  const loanSummary = [
    d.loanTypeLabel && d.loanTypeLabel !== 'Not specified' ? d.loanTypeLabel : '',
    d.bankName && d.bankName !== 'Not specified' ? `Bank: ${d.bankName}` : '',
    d.borrowerTypeLabel && d.borrowerTypeLabel !== 'Not specified' ? `Type: ${d.borrowerTypeLabel}` : '',
  ]
    .filter(Boolean)
    .join(' | ');

  const borrowerName = d.borrower?.name && d.borrower.name !== 'Not provided' ? d.borrower.name : '';
  const refName = d.reference?.name && d.reference.name !== 'Not provided' ? d.reference.name : '';

  const hasNarrative = Boolean(d.promoterBorrowerDetails?.trim() || d.natureOfLoanNarrative?.trim());

  return `<!DOCTYPE html>
  <html>
  <head><meta charset="utf-8" /><style>${COMMON_STYLES}</style></head>
  <body>
    <!-- PAGE 1 -->
    <div class="sheet-page">
      <div class="top-header">
        <div class="top-header-left">S.NO. : <span style="font-weight:400;">${escapeHtml(d.proposalNumber)}</span></div>
        <div class="top-header-center">
          <div class="firm-name">${escapeHtml(L.firmTitle)}</div>
          <div class="form-subtitle">PROPOSAL DETAILS</div>
        </div>
        <div class="top-header-right">DATE : <span class="inline-underline">${escapeHtml(d.proposalDate)}</span></div>
      </div>

      <table style="border: 1px solid #000000;">
        <tbody>
          <tr>
            <td style="width:50%; padding:6px 10px 8px 10px;">
              <div style="font-weight:600; margin-bottom:2px;">Borrower Name &amp; Address :</div>
              <div class="ruled-line">${escapeHtml(borrowerName)}</div>
              <div class="ruled-line">${escapeHtml(d.borrower?.address || '')}</div>
              <div class="field-line-row">
                <span class="field-line-label">Mobile No. :</span>
                <span class="field-line-fill">${escapeHtml(d.borrower?.mobile || '')}</span>
              </div>
              <div class="field-line-row">
                <span class="field-line-label">Email Id :</span>
                <span class="field-line-fill">${escapeHtml(d.borrower?.email || '')}</span>
              </div>
            </td>
            <td style="width:50%; padding:6px 10px 8px 10px;">
              <div style="font-weight:600; margin-bottom:2px;">Reference Name &amp; Address :</div>
              <div class="ruled-line">${escapeHtml(refName)}</div>
              <div class="ruled-line">${escapeHtml(d.reference?.address || '')}</div>
              <div class="field-line-row">
                <span class="field-line-label">Mobile No. :</span>
                <span class="field-line-fill">${escapeHtml(d.reference?.mobile || '')}</span>
              </div>
              <div class="field-line-row">
                <span class="field-line-label">Email Id :</span>
                <span class="field-line-fill">${escapeHtml(d.reference?.email || '')}</span>
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:0;">
              <table class="nested-table">
                <colgroup>
                  <col style="width:11%;" />
                  <col style="width:31%;" />
                  <col style="width:29%;" />
                  <col style="width:29%;" />
                </colgroup>
                <thead>
                  <tr>
                    <th class="th-center">S.NO.</th>
                    <th class="th-center">KYC</th>
                    <th class="th-center">PAN Card</th>
                    <th class="th-center">Aadhar Card</th>
                  </tr>
                </thead>
                <tbody>
                  ${kycRowsHtml.join('')}
                </tbody>
              </table>
            </td>
            <td style="padding:0;">
              <table class="nested-table">
                <colgroup>
                  <col style="width:11%;" />
                  <col style="width:29%;" />
                  ${itrYears.map(() => `<col style="width:${itrColWidth}%;" />`).join('')}
                </colgroup>
                <thead>
                  <tr>
                    <th class="th-center">S.NO.</th>
                    <th class="th-center">ITR</th>
                    ${itrYears.map((yr) => `<th class="th-center">${escapeHtml(yr)}</th>`).join('')}
                  </tr>
                </thead>
                <tbody>
                  ${itrRowsHtml.join('')}
                </tbody>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:0;">
              <table class="nested-table">
                <tbody>
                  <tr>
                    <td style="padding:5px 8px; font-weight:600;">
                      Nature of Loan : ${loanSummary ? `<span style="font-weight:400;">${escapeHtml(loanSummary)}</span>` : ''}
                    </td>
                  </tr>
                  <tr><td style="height:22px;">&nbsp;</td></tr>
                  <tr><td style="height:22px;">&nbsp;</td></tr>
                </tbody>
              </table>
            </td>
            <td style="padding:0;">
              <table class="nested-table">
                <tbody>
                  <tr>
                    <td style="padding:5px 8px; font-weight:600;">
                      GST Details${gstSummary ? ` : <span style="font-weight:400;">${escapeHtml(gstSummary)}</span>` : ''}
                    </td>
                  </tr>
                  <tr><td style="height:22px;">&nbsp;</td></tr>
                  <tr><td style="height:22px;">&nbsp;</td></tr>
                </tbody>
              </table>
            </td>
          </tr>
        </tbody>
      </table>

      <div style="margin-top:12px;">
        <div style="font-weight:600; margin-bottom:4px;">Notes :</div>
        <div style="white-space:pre-wrap; min-height:28px;">${escapeHtml(d.notes || '')}</div>
      </div>

      <div class="footer-note">
        <span>${escapeHtml(L.disclaimer)}</span>
        <span>${escapeHtml(reportNumber)} · Page 1</span>
      </div>
    </div>

    <!-- PAGE 2 -->
    <div class="page-break"></div>
    <div class="sheet-page">
      <div style="display:flex; justify-content:space-between; font-size:10px; color:#444; margin-bottom:6px;">
        <span>${escapeHtml(L.firmTitle)} — ${escapeHtml(d.proposalNumber)}</span>
        <span>${escapeHtml(d.proposalDate)}</span>
      </div>

      <table style="border: 1px solid #000000;">
        <tbody>
          <tr>
            <td style="width:47%; padding:0;">
              <table class="nested-table">
                <colgroup>
                  <col style="width:20%;" />
                  <col style="width:22%;" />
                  <col style="width:16%;" />
                  <col style="width:20%;" />
                  <col style="width:22%;" />
                </colgroup>
                <thead>
                  <tr>
                    <th>Nature of loan</th>
                    <th>Loan amount</th>
                    <th>EMI</th>
                    <th>Bank</th>
                    <th>Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  ${loanRowsHtml.join('')}
                </tbody>
              </table>
            </td>
            <td style="width:53%; padding:6px 10px;">
              <div style="font-weight:600; margin-bottom:6px;">Property Details :</div>
              ${renderRuledLines(propLines, Math.max(3, propLines.length))}
            </td>
          </tr>
          <tr>
            <td style="padding:5px 8px; min-height:36px;">
              <div style="font-weight:600;">Loan amount required :</div>
              <div style="margin-top:4px; font-weight:600;">${escapeHtml(d.requestedLoanAmount === 'Not provided' ? '' : d.requestedLoanAmount)}</div>
            </td>
            <td style="padding:5px 8px; min-height:36px;">
              <div style="display:flex; gap:12px;">
                <div style="flex:1;">
                  <div style="font-weight:600;">Card Value :</div>
                  <div style="margin-top:4px;">${escapeHtml(cardValues)}</div>
                </div>
                <div style="flex:1;">
                  <div style="font-weight:600;">Market Value :</div>
                  <div style="margin-top:4px;">${escapeHtml(marketValues)}</div>
                </div>
              </div>
            </td>
          </tr>
        </tbody>
      </table>

      <div style="margin-top: 24px;">
        <div style="display:flex; justify-content:space-around; font-weight:700; font-size:11px; margin-bottom:10px; text-transform:uppercase;">
          <div style="width:48%; text-align:center;">DETAILS OF THE PROMOTER / BORROWER</div>
          <div style="width:48%; text-align:center;">NATURE OF THE LOAN</div>
        </div>

        ${
          hasNarrative
            ? `<div style="display:flex; gap:20px; border-top:1px solid #000; border-bottom:1px solid #000; padding:8px 4px; min-height:110px;">
                <div style="width:50%; white-space:pre-wrap; border-right:1px solid #ccc; padding-right:10px;">${escapeHtml(d.promoterBorrowerDetails || '')}</div>
                <div style="width:50%; white-space:pre-wrap; padding-left:4px;">${escapeHtml(d.natureOfLoanNarrative || '')}</div>
              </div>`
            : `${renderRuledLines([], 5)}`
        }
      </div>

      <div class="footer-note" style="margin-top:14px;">
        <span>${escapeHtml(L.disclaimer)}</span>
        <span>${escapeHtml(reportNumber)} · Generated ${escapeHtml(formatIndianDate(generatedAt, { includeTime: true }))} by ${escapeHtml(generatedByName)}</span>
      </div>
    </div>
  </body>
  </html>`;
}

export async function renderReportHtml(params) {
  if (params.snapshotData?.resourceType === 'PROPERTY') {
    return renderPropertyFormHtml(params);
  }
  return renderProposalHtml(params);
}

async function resolveLaunchOptions() {
  const localPath = findBrowserExecutable();
  if (localPath) {
    return {
      executablePath: localPath,
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
    };
  }

  if (process.platform === 'linux') {
    // Disable WebGL/SwiftShader extraction for faster PDF-only rendering on Linux hosts like Render
    chromium.setGraphicsMode = false;
    const execPath = await chromium.executablePath();
    if (execPath) {
      return {
        executablePath: execPath,
        headless: chromium.headless,
        defaultViewport: chromium.defaultViewport,
        args: [...chromium.args, '--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage'],
      };
    }
  }

  throw new ServiceUnavailableError(
    'PDF rendering browser is unavailable. Configure PUPPETEER_EXECUTABLE_PATH or deploy with Chromium support.'
  );
}

export async function renderCustomHtmlToPdf(html, { landscape = false, footerRightLabel = '' } = {}) {
  const launchOptions = await resolveLaunchOptions();
  const browser = await puppeteer.launch(launchOptions);

  try {
    const page = await browser.newPage();
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      const url = req.url();
      if (url.startsWith('data:') || url === 'about:blank') {
        req.continue();
      } else {
        req.abort();
      }
    });

    await page.setContent(html, { waitUntil: 'domcontentloaded' });
    const safeLabel = escapeHtml(footerRightLabel || '');
    const pdfBuffer = await page.pdf({
      format: 'A4',
      landscape: Boolean(landscape),
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: '<div></div>',
      footerTemplate: `<div style="font-size:8px;width:100%;display:flex;justify-content:space-between;padding:0 12mm;color:#737379;"><span>${safeLabel}</span><span>Page <span class="pageNumber"></span> of <span class="totalPages"></span></span></div>`,
      margin: { top: '12mm', right: '12mm', bottom: '14mm', left: '12mm' },
    });
    return Buffer.from(pdfBuffer);
  } finally {
    await browser.close();
  }
}

export async function generatePdfBuffer({
  snapshotData,
  templateCode,
  orientation = 'landscape',
  language = 'en',
  reportNumber,
  generatedAt,
  generatedByName,
}) {
  const html = await renderReportHtml({
    snapshotData,
    templateCode,
    language,
    reportNumber,
    generatedAt,
    generatedByName,
  });

  const resolvedLandscape =
    templateCode === 'PROV_PROPERTY_FORM' ||
    templateCode === 'PROV_LOAN_PROPOSAL_FORM' ||
    orientation === 'landscape';

  const launchOptions = await resolveLaunchOptions();
  const browser = await puppeteer.launch(launchOptions);

  try {
    const page = await browser.newPage();
    // Block all external network requests to prevent SSRF from report HTML
    await page.setRequestInterception(true);
    page.on('request', (req) => {
      const url = req.url();
      if (url.startsWith('data:') || url === 'about:blank') {
        req.continue();
      } else {
        req.abort();
      }
    });

    await page.setContent(html, { waitUntil: 'domcontentloaded' });
    const pdfBuffer = await page.pdf({
      format: 'A4',
      landscape: resolvedLandscape,
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: '<div></div>',
      footerTemplate:
        '<div style="font-size:8px;width:100%;text-align:right;padding-right:12mm;color:#737379;">Page <span class="pageNumber"></span> of <span class="totalPages"></span></div>',
      margin: { top: '9mm', right: '11mm', bottom: '12mm', left: '11mm' },
    });
    return Buffer.from(pdfBuffer);
  } finally {
    await browser.close();
  }
}

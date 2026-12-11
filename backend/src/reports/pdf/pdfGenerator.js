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
  @page { margin: 12mm 12mm 14mm 12mm; }
  * { box-sizing: border-box; }
  body {
    font-family: 'Inter', 'Noto Sans', 'Noto Sans Telugu', 'Noto Sans Devanagari', 'Segoe UI', Arial, sans-serif;
    color: #1D1D1F;
    font-size: 11px;
    line-height: 1.4;
    margin: 0;
  }
  .page-break { page-break-before: always; }
  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  th, td { border: 1px solid #1D1D1F; padding: 5px 7px; vertical-align: top; word-wrap: break-word; }
  th { background: #F5F5F7; font-weight: 600; text-align: left; }
  .header-row { display: flex; justify-content: space-between; align-items: baseline; margin-bottom: 6px; }
  .firm-title { font-size: 16px; font-weight: 700; letter-spacing: 0.04em; text-align: center; flex: 1; }
  .meta-right { font-size: 11px; font-weight: 600; text-align: right; min-width: 170px; }
  .meta-left { font-size: 10px; color: #626268; min-width: 170px; }
  .disclaimer { margin-top: 8px; font-size: 9.5px; color: #626268; border-top: 1px solid #D2D2D7; padding-top: 4px; }
  .badge { display: inline-block; padding: 1px 6px; border-radius: 4px; border: 1px solid #D2D2D7; font-size: 9.5px; font-weight: 600; }
  .photo-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 8px; }
  .photo-card { border: 1px solid #D2D2D7; padding: 4px; border-radius: 4px; }
  .photo-card img { width: 100%; height: 130px; object-fit: cover; display: block; }
  .photo-caption { font-size: 9.5px; color: #626268; margin-top: 3px; }
`;

function renderPropertyFormHtml({ snapshotData, language, reportNumber, generatedAt, generatedByName }) {
  const L = getLabels(language);
  const d = snapshotData;
  const primaryOwner = d.owners?.[0] || {};
  const extraOwners = (d.owners || []).slice(1);
  const parcels = d.parcels?.length ? d.parcels : [{}];

  const ownerText = [
    primaryOwner.name,
    primaryOwner.mobile ? `Tel: ${primaryOwner.mobile}` : '',
    primaryOwner.email ? `Email: ${primaryOwner.email}` : '',
    primaryOwner.address,
  ]
    .filter(Boolean)
    .join('<br/>');

  const refText = [
    d.reference?.name,
    d.reference?.mobile ? `Tel: ${d.reference.mobile}` : '',
    d.reference?.email ? `Email: ${d.reference.email}` : '',
    d.reference?.address,
  ]
    .filter(Boolean)
    .join('<br/>');

  const parcelRows = parcels
    .map(
      (p) => `
    <tr>
      <td>${escapeHtml(p.propertyDetails)}</td>
      <td>${escapeHtml(p.extent)}</td>
      <td>${escapeHtml(p.surveyNumber)}</td>
      <td>${escapeHtml(p.village)}</td>
      <td>${escapeHtml(p.mandal)}</td>
      <td>${escapeHtml(p.district)}</td>
    </tr>`
    )
    .join('');

  const extraSection =
    extraOwners.length > 0 ||
    d.thirdPartyAgreements?.entries?.length > 0 ||
    d.courtCases?.entries?.length > 0 ||
    d.photos?.length > 0 ||
    d.coordinates
      ? `
    <div class="page-break"></div>
    <div class="header-row">
      <div class="meta-left">${escapeHtml(d.propertyNumber)} — Continuation</div>
      <div class="firm-title">${escapeHtml(L.firmTitle)}</div>
      <div class="meta-right">${escapeHtml(L.date)}: ${escapeHtml(d.propertyDate)}</div>
    </div>
    ${
      extraOwners.length > 0
        ? `<h4>Additional Owners</h4>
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
        ? `<h4>${escapeHtml(L.thirdPartyAgreements)} Details</h4>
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
        ? `<h4>${escapeHtml(L.courtCases)} Details</h4>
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
        ? `<h4>Property Photographs</h4>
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
    }`
      : '';

  return `<!DOCTYPE html>
  <html>
  <head><meta charset="utf-8" /><style>${COMMON_STYLES}</style></head>
  <body>
    <div class="header-row">
      <div class="meta-left">${escapeHtml(d.propertyNumber)} | ${escapeHtml(reportNumber)}</div>
      <div class="firm-title">${escapeHtml(L.firmTitle)}</div>
      <div class="meta-right">${escapeHtml(L.date)} : ${escapeHtml(d.propertyDate)}</div>
    </div>

    <table>
      <tbody>
        <tr>
          <td style="width:50%; min-height:72px;">
            <div style="font-weight:600; border-bottom:1px solid #D2D2D7; padding-bottom:3px; margin-bottom:4px;">${escapeHtml(L.ownerBlock)}</div>
            <div>${ownerText || 'Not provided'}</div>
            ${extraOwners.length > 0 ? `<div style="margin-top:4px; font-size:9.5px; color:#626268;">+ ${extraOwners.length} additional owner(s) on continuation page</div>` : ''}
          </td>
          <td style="width:50%; min-height:72px;">
            <div style="font-weight:600; border-bottom:1px solid #D2D2D7; padding-bottom:3px; margin-bottom:4px;">${escapeHtml(L.referenceBlock)}</div>
            <div>${refText || 'Not provided'}</div>
          </td>
        </tr>
      </tbody>
    </table>

    <table style="margin-top:-1px;">
      <thead>
        <tr>
          <th style="width:24%;">${escapeHtml(L.propertyDetails)}</th>
          <th style="width:14%;">${escapeHtml(L.extent)}</th>
          <th style="width:14%;">${escapeHtml(L.surveyNo)}</th>
          <th style="width:16%;">${escapeHtml(L.village)}</th>
          <th style="width:16%;">${escapeHtml(L.mandal)}</th>
          <th style="width:16%;">${escapeHtml(L.district)}</th>
        </tr>
      </thead>
      <tbody>
        ${parcelRows}
        <tr>
          <th>${escapeHtml(L.title)}</th>
          <td colspan="5">${escapeHtml(d.titleDetails)}</td>
        </tr>
      </tbody>
    </table>

    <table style="margin-top:-1px;">
      <tbody>
        <tr>
          <th style="width:22%;">${escapeHtml(L.saleDevOthers)}</th>
          <td style="width:20%;">${escapeHtml(d.transactionType)}</td>
          <td rowspan="8" style="width:58%;">
            <div style="font-weight:600; margin-bottom:4px;">${escapeHtml(L.generalNotes)}</div>
            <div style="white-space:pre-wrap;">${escapeHtml(d.generalNotes || '—')}</div>
          </td>
        </tr>
        <tr>
          <th>${escapeHtml(L.natureOfLandUse)}</th>
          <td>${escapeHtml(d.landUse)}</td>
        </tr>
        <tr>
          <th>${escapeHtml(L.thirdPartyAgreements)}</th>
          <td><span class="badge">${escapeHtml(d.thirdPartyAgreements?.status)}</span></td>
        </tr>
        <tr>
          <th>${escapeHtml(L.courtCases)}</th>
          <td><span class="badge">${escapeHtml(d.courtCases?.status)}</span></td>
        </tr>
        <tr>
          <th>${escapeHtml(L.ownerRate)}</th>
          <td>${escapeHtml(d.valuations?.ownerRate)}</td>
        </tr>
        <tr>
          <th>${escapeHtml(L.cardValue)}</th>
          <td>${escapeHtml(d.valuations?.cardValue)}</td>
        </tr>
        <tr>
          <th>${escapeHtml(L.marketValue)}</th>
          <td>${escapeHtml(d.valuations?.marketValue)}</td>
        </tr>
        <tr>
          <th>${escapeHtml(L.anyOtherIssues)}</th>
          <td>${escapeHtml(d.otherIssuesStatus)} — ${escapeHtml(d.otherIssues)}</td>
        </tr>
        <tr>
          <th>${escapeHtml(L.landmark)}</th>
          <td colspan="2">${escapeHtml(d.landmark)}</td>
        </tr>
      </tbody>
    </table>

    <div class="disclaimer">
      ${escapeHtml(L.disclaimer)} | Generated: ${escapeHtml(formatIndianDate(generatedAt, { includeTime: true }))} by ${escapeHtml(generatedByName)}
    </div>
    ${extraSection}
  </body>
  </html>`;
}

function renderProposalHtml({ snapshotData, templateCode, language, reportNumber, generatedAt, generatedByName }) {
  const L = getLabels(language);
  const d = snapshotData;

  const kycRows = (d.kycRecords || [])
    .map(
      (k) => `
    <tr>
      <td>${escapeHtml(k.partyLabel)}</td>
      <td>${escapeHtml(k.panStatus)} ${k.panMasked ? `(${escapeHtml(k.panMasked)})` : ''}</td>
      <td>${escapeHtml(k.aadhaarStatus)} ${k.aadhaarMasked ? `(${escapeHtml(k.aadhaarMasked)})` : ''}</td>
      <td>${escapeHtml([k.panRemarks, k.aadhaarRemarks].filter(Boolean).join('; ') || '—')}</td>
    </tr>`
    )
    .join('');

  const itrRows = (d.itrRecords || [])
    .map(
      (i) => `
    <tr>
      <td>${escapeHtml(i.partyLabel)}</td>
      <td>${escapeHtml(i.yearLabel)} (${escapeHtml(i.yearClassification)})</td>
      <td>${escapeHtml(i.status)}</td>
      <td>${escapeHtml(i.remarks || '—')}</td>
    </tr>`
    )
    .join('');

  const loanRows = (d.existingLoans || [])
    .map(
      (l) => `
    <tr>
      <td>${escapeHtml(l.loanNature)}</td>
      <td>${escapeHtml(l.loanAmount)}</td>
      <td>${escapeHtml(l.emi)}</td>
      <td>${escapeHtml(l.bankName)}</td>
      <td>${escapeHtml(l.remarks || '—')}</td>
    </tr>`
    )
    .join('');

  const propRows = (d.linkedProperties || [])
    .map(
      (p) => `
    <tr>
      <td>${escapeHtml(p.propertyNumber)} — ${escapeHtml(p.description)}<br/><span style="color:#626268;">${escapeHtml(p.owners)} | ${escapeHtml(p.parcelsSummary)}</span></td>
      <td>${escapeHtml(p.cardValue)}</td>
      <td>${escapeHtml(p.marketValue)}</td>
    </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
  <html>
  <head><meta charset="utf-8" /><style>${COMMON_STYLES}</style></head>
  <body>
    <div class="header-row">
      <div class="meta-left">${escapeHtml(reportNumber)}</div>
      <div class="firm-title">${escapeHtml(L.firmTitle)} — ${escapeHtml(d.proposalNumber)}</div>
      <div class="meta-right">${escapeHtml(L.date)}: ${escapeHtml(d.proposalDate)}</div>
    </div>
    <p style="font-size:9.5px; color:#626268; margin:2px 0 8px 0;">${escapeHtml(L.provisionalProposalNotice)} (${escapeHtml(templateCode)})</p>

    <h4>Page 1 — Applicant, KYC, ITR &amp; GST</h4>
    <table>
      <tbody>
        <tr>
          <th style="width:22%;">${escapeHtml(L.sno)} / ${escapeHtml(L.date)}</th>
          <td style="width:28%;">${escapeHtml(d.proposalNumber)} | ${escapeHtml(d.proposalDate)}</td>
          <th style="width:22%;">Status / Borrower Type</th>
          <td style="width:28%;">${escapeHtml(d.status)} | ${escapeHtml(d.borrowerTypeLabel)}</td>
        </tr>
        <tr>
          <th>${escapeHtml(L.borrowerDetails)}</th>
          <td><strong>${escapeHtml(d.borrower?.name)}</strong><br/>${escapeHtml(d.borrower?.address)}</td>
          <th>${escapeHtml(L.contactDetails)}</th>
          <td>${escapeHtml(d.borrower?.mobile)}<br/>${escapeHtml(d.borrower?.email)}</td>
        </tr>
        <tr>
          <th>${escapeHtml(L.referenceDetails)}</th>
          <td colspan="3"><strong>${escapeHtml(d.reference?.name)}</strong> — ${escapeHtml(d.reference?.mobile)} ${escapeHtml(d.reference?.email)} — ${escapeHtml(d.reference?.address)}</td>
        </tr>
      </tbody>
    </table>

    <h5 style="margin:8px 0 4px 0;">${escapeHtml(L.kycSection)}</h5>
    <table>
      <thead><tr><th>Party</th><th>PAN</th><th>Aadhaar</th><th>Remarks</th></tr></thead>
      <tbody>${kycRows || '<tr><td colspan="4">No KYC entries recorded</td></tr>'}</tbody>
    </table>

    <h5 style="margin:8px 0 4px 0;">${escapeHtml(L.itrSection)}</h5>
    <table>
      <thead><tr><th>Party</th><th>Year</th><th>Status</th><th>Remarks</th></tr></thead>
      <tbody>${itrRows || '<tr><td colspan="4">No ITR entries recorded</td></tr>'}</tbody>
    </table>

    <table style="margin-top:8px;">
      <tbody>
        <tr>
          <th style="width:24%;">${escapeHtml(L.natureOfLoan)}</th>
          <td>${escapeHtml(d.loanTypeLabel)} | ${escapeHtml(d.bankName)}</td>
        </tr>
        <tr>
          <th>${escapeHtml(L.gstDetails)}</th>
          <td>${(d.gstRecords || []).map((g) => `${g.applicability} / ${g.registrationStatus} ${g.gstin ? `(${g.gstin})` : ''}`).join('; ') || 'Not provided'}</td>
        </tr>
        <tr>
          <th>${escapeHtml(L.notes)}</th>
          <td style="white-space:pre-wrap;">${escapeHtml(d.notes || '—')}</td>
        </tr>
      </tbody>
    </table>

    <div class="page-break"></div>
    <div class="header-row">
      <div class="meta-left">${escapeHtml(d.proposalNumber)} — Page 2</div>
      <div class="firm-title">${escapeHtml(L.firmTitle)}</div>
      <div class="meta-right">${escapeHtml(L.loanAmountRequired)}: ${escapeHtml(d.requestedLoanAmount)}</div>
    </div>

    <h5 style="margin:6px 0 4px 0;">${escapeHtml(L.loanDetailsTable)}</h5>
    <table>
      <thead><tr><th>${escapeHtml(L.natureOfLoan)}</th><th>${escapeHtml(L.loanAmount)}</th><th>${escapeHtml(L.emi)}</th><th>${escapeHtml(L.bank)}</th><th>${escapeHtml(L.remarks)}</th></tr></thead>
      <tbody>${loanRows || '<tr><td colspan="5">No existing loan rows recorded</td></tr>'}</tbody>
    </table>

    <h5 style="margin:8px 0 4px 0;">Linked Properties &amp; Valuations</h5>
    <table>
      <thead><tr><th>${escapeHtml(L.propertyDetails)}</th><th>${escapeHtml(L.cardValue)}</th><th>${escapeHtml(L.marketValue)}</th></tr></thead>
      <tbody>${propRows || '<tr><td colspan="3">No properties linked</td></tr>'}</tbody>
    </table>

    <table style="margin-top:8px;">
      <tbody>
        <tr>
          <th style="width:26%;">${escapeHtml(L.loanAmountRequired)}</th>
          <td><strong>${escapeHtml(d.requestedLoanAmount)}</strong></td>
        </tr>
        <tr>
          <th>${escapeHtml(L.promoterDetails)}</th>
          <td style="white-space:pre-wrap;">${escapeHtml(d.promoterBorrowerDetails || '—')}</td>
        </tr>
        <tr>
          <th>${escapeHtml(L.natureOfLoanNarrative)}</th>
          <td style="white-space:pre-wrap;">${escapeHtml(d.natureOfLoanNarrative || '—')}</td>
        </tr>
      </tbody>
    </table>

    <div class="disclaimer">
      ${escapeHtml(L.disclaimer)} | Generated: ${escapeHtml(formatIndianDate(generatedAt, { includeTime: true }))} by ${escapeHtml(generatedByName)}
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

export async function generatePdfBuffer({
  snapshotData,
  templateCode,
  orientation = 'portrait',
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
      landscape: orientation === 'landscape',
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: '<div></div>',
      footerTemplate:
        '<div style="font-size:8px;width:100%;text-align:right;padding-right:12mm;color:#737379;">Page <span class="pageNumber"></span> of <span class="totalPages"></span></div>',
      margin: { top: '10mm', right: '10mm', bottom: '14mm', left: '10mm' },
    });
    return Buffer.from(pdfBuffer);
  } finally {
    await browser.close();
  }
}

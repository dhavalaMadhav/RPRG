import ExcelJS from 'exceljs';
import { stringify } from 'csv-stringify/sync';
import { LoanProposal, Property, ProposalProperty, AuditLog } from '../../models/index.js';
import { decimalToString } from '../../utils/decimal.js';
import { formatIndianDate } from '../../utils/date.js';

/**
 * Prevents spreadsheet formula injection (CWE-1236) by prefixing cells
 * that start with =, +, -, @, tab, or carriage return with a single quote.
 */
export function sanitizeSpreadsheetCell(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return value;
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

function sanitizeRow(row) {
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    out[k] = sanitizeSpreadsheetCell(v);
  }
  return out;
}

function addStyledSheet(workbook, name, columns, rows) {
  const sheet = workbook.addWorksheet(name);
  sheet.columns = columns.map((c) => ({ header: c.header, key: c.key, width: c.width || 22 }));
  sheet.getRow(1).font = { bold: true };
  for (const row of rows) {
    sheet.addRow(sanitizeRow(row));
  }
  return sheet;
}

export async function generateExportWorkbook({ type = 'PROPOSALS', filters = {}, format = 'XLSX' }) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'RPRG Portal — ATFMS';
  workbook.created = new Date();

  let csvRows = [];

  if (type === 'PROPOSALS' || type === 'ALL') {
    const proposalFilter = { deletedAt: null };
    if (filters.status) proposalFilter.status = filters.status;
    if (filters.ids?.length) proposalFilter._id = { $in: filters.ids };

    const proposals = await LoanProposal.find(proposalFilter)
      .sort({ updatedAt: -1 })
      .limit(5000)
      .populate('borrowerPartyId', 'name mobile email fullAddressText')
      .populate('referencePartyId', 'name mobile')
      .lean();

    const proposalRows = proposals.map((p) => ({
      proposalNumber: p.proposalNumber,
      proposalDate: formatIndianDate(p.proposalDate),
      borrowerName: p.borrowerPartyId?.name || '',
      borrowerMobile: p.borrowerPartyId?.mobile || '',
      borrowerType: p.borrowerTypeLabel || '',
      loanType: p.loanTypeLabel || '',
      requestedAmountINR: decimalToString(p.requestedLoanAmount) || '',
      bankName: p.bankName || '',
      status: p.status,
      referenceName: p.referencePartyId?.name || '',
      notes: p.notes || '',
    }));

    const checklistRows = [];
    for (const p of proposals) {
      for (const c of p.documentChecklist || []) {
        checklistRows.push({
          proposalNumber: p.proposalNumber,
          category: c.categoryLabel,
          applicableTo: c.applicableTo || '',
          status: c.status,
          remarks: c.remarks || '',
        });
      }
    }

    addStyledSheet(
      workbook,
      'Proposals',
      [
        { header: 'Proposal ID', key: 'proposalNumber', width: 20 },
        { header: 'Date', key: 'proposalDate', width: 14 },
        { header: 'Borrower Name', key: 'borrowerName', width: 26 },
        { header: 'Mobile', key: 'borrowerMobile', width: 16 },
        { header: 'Borrower Type', key: 'borrowerType', width: 18 },
        { header: 'Nature of Loan', key: 'loanType', width: 22 },
        { header: 'Requested Amount (INR)', key: 'requestedAmountINR', width: 22 },
        { header: 'Bank', key: 'bankName', width: 22 },
        { header: 'Status', key: 'status', width: 20 },
        { header: 'Reference', key: 'referenceName', width: 22 },
        { header: 'Notes', key: 'notes', width: 32 },
      ],
      proposalRows
    );

    addStyledSheet(
      workbook,
      'Document Status',
      [
        { header: 'Proposal ID', key: 'proposalNumber', width: 20 },
        { header: 'Document Category', key: 'category', width: 26 },
        { header: 'Applicable To', key: 'applicableTo', width: 20 },
        { header: 'Status', key: 'status', width: 16 },
        { header: 'Remarks', key: 'remarks', width: 32 },
      ],
      checklistRows
    );

    csvRows = proposalRows;
  }

  if (type === 'PROPERTIES' || type === 'ALL') {
    const propFilter = { deletedAt: null };
    if (filters.ids?.length) propFilter._id = { $in: filters.ids };

    const properties = await Property.find(propFilter)
      .sort({ updatedAt: -1 })
      .limit(5000)
      .populate('owners.partyId', 'name mobile email fullAddressText')
      .lean();

    const propRows = properties.map((pr) => ({
      propertyNumber: pr.propertyNumber,
      propertyDate: formatIndianDate(pr.propertyDate),
      description: pr.description || '',
      propertyType: pr.propertyTypeLabel || '',
      transactionType: pr.transactionType || '',
      landUse: pr.landUseLabel || '',
      thirdPartyAgreements: pr.thirdPartyAgreements?.status || '',
      courtCases: pr.courtCases?.status || '',
      ownerRateINR: decimalToString(pr.valuations?.ownerRate?.amount) || '',
      cardValueINR: decimalToString(pr.valuations?.cardValue?.amount) || '',
      marketValueINR: decimalToString(pr.valuations?.marketValue?.amount) || '',
      landmark: pr.landmark || '',
    }));

    const ownerRows = [];
    const parcelRows = [];
    for (const pr of properties) {
      for (const o of pr.owners || []) {
        ownerRows.push({
          propertyNumber: pr.propertyNumber,
          ownerName: o.partyId?.name || '',
          mobile: o.partyId?.mobile || '',
          email: o.partyId?.email || '',
          address: o.partyId?.fullAddressText || '',
        });
      }
      for (const pa of pr.parcels || []) {
        parcelRows.push({
          propertyNumber: pr.propertyNumber,
          propertyDetails: pa.propertyDetails || '',
          extent: decimalToString(pa.extent) || '',
          extentUnit: pa.extentUnit || '',
          surveyNumber: pa.surveyNumber || '',
          village: pa.villageName || '',
          mandal: pa.mandalName || '',
          district: pa.districtName || '',
          state: pa.stateName || '',
        });
      }
    }

    addStyledSheet(
      workbook,
      'Properties',
      [
        { header: 'Property ID', key: 'propertyNumber', width: 20 },
        { header: 'Date', key: 'propertyDate', width: 14 },
        { header: 'Description', key: 'description', width: 28 },
        { header: 'Type', key: 'propertyType', width: 20 },
        { header: 'Transaction', key: 'transactionType', width: 16 },
        { header: 'Land Use', key: 'landUse', width: 18 },
        { header: 'Third-Party Agreements', key: 'thirdPartyAgreements', width: 20 },
        { header: 'Court Cases', key: 'courtCases', width: 16 },
        { header: 'Owner Rate (INR)', key: 'ownerRateINR', width: 18 },
        { header: 'Card Value (INR)', key: 'cardValueINR', width: 18 },
        { header: 'Market Value (INR)', key: 'marketValueINR', width: 18 },
        { header: 'Landmark', key: 'landmark', width: 26 },
      ],
      propRows
    );

    addStyledSheet(
      workbook,
      'Owners',
      [
        { header: 'Property ID', key: 'propertyNumber', width: 20 },
        { header: 'Owner Name', key: 'ownerName', width: 26 },
        { header: 'Mobile', key: 'mobile', width: 16 },
        { header: 'Email', key: 'email', width: 24 },
        { header: 'Address', key: 'address', width: 34 },
      ],
      ownerRows
    );

    addStyledSheet(
      workbook,
      'Property Parcels',
      [
        { header: 'Property ID', key: 'propertyNumber', width: 20 },
        { header: 'Property Details', key: 'propertyDetails', width: 26 },
        { header: 'Extent', key: 'extent', width: 12 },
        { header: 'Unit', key: 'extentUnit', width: 12 },
        { header: 'Sy. No.', key: 'surveyNumber', width: 14 },
        { header: 'Village', key: 'village', width: 18 },
        { header: 'Mandal/Taluq', key: 'mandal', width: 18 },
        { header: 'District', key: 'district', width: 18 },
        { header: 'State', key: 'state', width: 16 },
      ],
      parcelRows
    );

    if (type === 'PROPERTIES') csvRows = propRows;
  }

  if (type === 'ALL') {
    const links = await ProposalProperty.find({ deletedAt: null })
      .populate('proposalId', 'proposalNumber status')
      .populate('propertyId', 'propertyNumber description')
      .lean();

    const linkRows = links
      .filter((l) => l.proposalId && l.propertyId)
      .map((l) => ({
        proposalNumber: l.proposalId.proposalNumber,
        proposalStatus: l.proposalId.status,
        propertyNumber: l.propertyId.propertyNumber,
        propertyDescription: l.propertyId.description || '',
        linkedAt: formatIndianDate(l.linkedAt),
      }));

    addStyledSheet(
      workbook,
      'Linked Records',
      [
        { header: 'Proposal ID', key: 'proposalNumber', width: 20 },
        { header: 'Proposal Status', key: 'proposalStatus', width: 20 },
        { header: 'Property ID', key: 'propertyNumber', width: 20 },
        { header: 'Property Description', key: 'propertyDescription', width: 28 },
        { header: 'Linked Date', key: 'linkedAt', width: 16 },
      ],
      linkRows
    );
  }

  if (type === 'AUDIT') {
    const logs = await AuditLog.find().sort({ timestamp: -1 }).limit(5000).lean();
    const auditRows = logs.map((l) => ({
      timestamp: formatIndianDate(l.timestamp, { includeTime: true }),
      actorName: l.actorName,
      actorRole: l.actorRole,
      action: l.action,
      resourceType: l.resourceType,
      resourceNumber: l.resourceNumber,
      description: l.description,
      result: l.result,
    }));
    addStyledSheet(
      workbook,
      'Audit Logs',
      [
        { header: 'Timestamp', key: 'timestamp', width: 22 },
        { header: 'Employee', key: 'actorName', width: 22 },
        { header: 'Role', key: 'actorRole', width: 14 },
        { header: 'Action', key: 'action', width: 18 },
        { header: 'Resource', key: 'resourceType', width: 16 },
        { header: 'Record ID', key: 'resourceNumber', width: 20 },
        { header: 'Description', key: 'description', width: 40 },
        { header: 'Result', key: 'result', width: 12 },
      ],
      auditRows
    );
    csvRows = auditRows;
  }

  if (format === 'CSV') {
    const safeRows = csvRows.map(sanitizeRow);
    const csvStr = stringify(safeRows, { header: true });
    return {
      buffer: Buffer.from('\uFEFF' + csvStr, 'utf8'),
      mimeType: 'text/csv; charset=utf-8',
      extension: 'csv',
    };
  }

  const buffer = await workbook.xlsx.writeBuffer();
  return {
    buffer: Buffer.from(buffer),
    mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    extension: 'xlsx',
  };
}

import {
  Property,
  LoanProposal,
  ProposalProperty,
  MediaFile,
} from '../../models/index.js';
import { decimalToString, formatINR } from '../../utils/decimal.js';
import { formatIndianDate } from '../../utils/date.js';
import { getStorageAdapter } from '../../storage/storageAdapter.js';
import { MEDIA_STATUS } from '../../constants/index.js';
import { NotFoundError } from '../../utils/errors.js';

function formatPartyBlock(party) {
  if (!party) return { name: 'Not provided', mobile: '', email: '', address: '' };
  return {
    name: party.name || 'Not provided',
    mobile: party.mobile || '',
    email: party.email || '',
    address: party.fullAddressText || '',
  };
}

function formatValuationDisplay(val = {}) {
  if (!val || val.amount === null || val.amount === undefined) {
    return 'Not provided';
  }
  const base = formatINR(val.amount);
  const parts = [base];
  if (val.basis === 'RATE_PER_UNIT' && val.unit) {
    parts.push(`/ ${val.unit}`);
  }
  if (val.sourceRemarks) {
    parts.push(`(${val.sourceRemarks})`);
  }
  return parts.join(' ');
}

async function loadCleanPhotos(resourceType, resourceId, limit = 6) {
  const photos = await MediaFile.find({
    resourceType,
    resourceId,
    mediaType: 'IMAGE',
    status: MEDIA_STATUS.CLEAN,
    deletedAt: null,
  })
    .limit(limit)
    .lean();

  const storage = getStorageAdapter();
  const out = [];
  for (const p of photos) {
    try {
      const key = p.thumbnailKey || p.previewKey || p.storageKey;
      const buf = await storage.getBuffer(key);
      const mime = p.thumbnailKey || p.previewKey ? 'image/webp' : p.declaredMimeType;
      out.push({
        id: String(p._id),
        caption: p.caption || p.originalFileName,
        dataUri: `data:${mime};base64,${buf.toString('base64')}`,
      });
    } catch {
      // Skip unreadable derivative gracefully
    }
  }
  return out;
}

export async function buildCanonicalPropertyReportData(propertyId, options = {}) {
  const prop = await Property.findOne({ _id: propertyId, deletedAt: null })
    .populate('owners.partyId')
    .populate('referencePartyId')
    .lean();

  if (!prop) throw new NotFoundError('Property not found.');

  const links = await ProposalProperty.find({ propertyId: prop._id, deletedAt: null })
    .populate({
      path: 'proposalId',
      match: { deletedAt: null },
      select: 'proposalNumber status requestedLoanAmount',
    })
    .lean();

  const photos = options.includePhotos ? await loadCleanPhotos('PROPERTY', prop._id) : [];

  return {
    resourceType: 'PROPERTY',
    resourceId: String(prop._id),
    resourceNumber: prop.propertyNumber,
    version: prop.version,
    propertyNumber: prop.propertyNumber,
    propertyDate: formatIndianDate(prop.propertyDate),
    description: prop.description || '',
    propertyTypeLabel: prop.propertyTypeLabel || '',
    owners: (prop.owners || []).map((o) => ({
      ...formatPartyBlock(o.partyId),
      ownershipShare: o.ownershipShare || '',
    })),
    reference: formatPartyBlock(prop.referencePartyId),
    parcels: (prop.parcels || []).map((pa) => ({
      propertyDetails: pa.propertyDetails || prop.description || '',
      extent: pa.extent ? `${decimalToString(pa.extent)} ${pa.extentUnit || ''}` : 'Not provided',
      surveyNumber: pa.surveyNumber || '',
      village: pa.villageName || '',
      mandal: pa.mandalName || '',
      district: pa.districtName || '',
      state: pa.stateName || '',
    })),
    titleDetails: prop.titleDetails || 'Not provided',
    transactionType: prop.transactionType
      ? prop.transactionType === 'OTHERS' && prop.transactionOtherDetails
        ? `Others — ${prop.transactionOtherDetails}`
        : prop.transactionType
      : 'Not provided',
    landUse: prop.landUseLabel
      ? `${prop.landUseLabel}${prop.landUseNotes ? ` (${prop.landUseNotes})` : ''}`
      : prop.landUseNotes || 'Not provided',
    thirdPartyAgreements: {
      status: prop.thirdPartyAgreements?.status || 'NOT_PROVIDED',
      entries: prop.thirdPartyAgreements?.entries || [],
    },
    courtCases: {
      status: prop.courtCases?.status || 'NOT_PROVIDED',
      entries: prop.courtCases?.entries || [],
    },
    valuations: {
      ownerRate: formatValuationDisplay(prop.valuations?.ownerRate),
      cardValue: formatValuationDisplay(prop.valuations?.cardValue),
      marketValue: formatValuationDisplay(prop.valuations?.marketValue),
    },
    otherIssuesStatus: prop.otherIssuesStatus || 'NOT_PROVIDED',
    otherIssues: prop.otherIssues || 'Not provided',
    generalNotes: prop.generalNotes || '',
    landmark: prop.landmark || 'Not provided',
    coordinates:
      options.includeLocation !== false && prop.location?.coordinates?.length === 2
        ? {
            longitude: prop.location.coordinates[0],
            latitude: prop.location.coordinates[1],
          }
        : null,
    linkedProposals: links
      .filter((l) => l.proposalId)
      .map((l) => ({
        proposalNumber: l.proposalId.proposalNumber,
        status: l.proposalId.status,
        requestedLoanAmount: formatINR(l.proposalId.requestedLoanAmount),
      })),
    photos,
  };
}

export async function buildCanonicalProposalReportData(proposalId, options = {}) {
  const propDoc = await LoanProposal.findOne({ _id: proposalId, deletedAt: null })
    .populate('borrowerPartyId')
    .populate('referencePartyId')
    .populate('parties.partyId')
    .lean();

  if (!propDoc) throw new NotFoundError('Loan proposal not found.');

  const links = await ProposalProperty.find({ proposalId: propDoc._id, deletedAt: null })
    .populate({
      path: 'propertyId',
      match: { deletedAt: null },
      populate: { path: 'owners.partyId', select: 'name mobile' },
    })
    .lean();

  const linkedProperties = [];
  for (const l of links) {
    if (!l.propertyId) continue;
    const p = l.propertyId;
    const photos = options.includePhotos ? await loadCleanPhotos('PROPERTY', p._id, 3) : [];
    linkedProperties.push({
      propertyNumber: p.propertyNumber,
      description: p.description || '',
      owners: (p.owners || []).map((o) => o.partyId?.name).filter(Boolean).join(', '),
      parcelsSummary: (p.parcels || [])
        .map((pa) => `Sy. ${pa.surveyNumber || '-'} (${decimalToString(pa.extent) || '-'} ${pa.extentUnit || ''}), ${pa.villageName || ''}`)
        .join('; '),
      ownerRate: formatValuationDisplay(p.valuations?.ownerRate),
      cardValue: formatValuationDisplay(p.valuations?.cardValue),
      marketValue: formatValuationDisplay(p.valuations?.marketValue),
      landmark: p.landmark || '',
      photos,
    });
  }

  return {
    resourceType: 'PROPOSAL',
    resourceId: String(propDoc._id),
    resourceNumber: propDoc.proposalNumber,
    version: propDoc.version,
    proposalNumber: propDoc.proposalNumber,
    proposalDate: formatIndianDate(propDoc.proposalDate),
    status: propDoc.status,
    borrowerTypeLabel: propDoc.borrowerTypeLabel || 'Not specified',
    borrower: formatPartyBlock(propDoc.borrowerPartyId),
    reference: formatPartyBlock(propDoc.referencePartyId),
    additionalParties: (propDoc.parties || []).map((p) => ({
      role: p.role,
      ...formatPartyBlock(p.partyId),
    })),
    // Strictly masked KYC only in report snapshots
    kycRecords: (propDoc.kycRecords || []).map((k) => ({
      partyRole: k.partyRole,
      partyLabel: k.partyLabel || k.partyRole,
      panStatus: k.panStatus,
      panApplicability: k.panApplicability,
      panMasked: k.panMasked || '',
      panRemarks: k.panRemarks || '',
      aadhaarStatus: k.aadhaarStatus,
      aadhaarApplicability: k.aadhaarApplicability,
      aadhaarMasked: k.aadhaarMasked || '',
      aadhaarRemarks: k.aadhaarRemarks || '',
    })),
    itrRecords: (propDoc.itrRecords || []).map((i) => ({
      partyRole: i.partyRole,
      partyLabel: i.partyLabel || i.partyRole,
      yearLabel: i.yearLabel,
      yearClassification: i.yearClassification,
      status: i.status,
      remarks: i.remarks || '',
    })),
    gstRecords: (propDoc.gstRecords || []).map((g) => ({
      applicability: g.applicability,
      registrationStatus: g.registrationStatus,
      gstin: g.gstin || '',
      registeredBusinessName: g.registeredBusinessName || '',
      remarks: g.remarks || '',
    })),
    loanTypeLabel: propDoc.loanTypeLabel || 'Not specified',
    requestedLoanAmount: formatINR(propDoc.requestedLoanAmount),
    bankName: propDoc.bankName || 'Not specified',
    existingLoans: (propDoc.existingLoans || []).map((l) => ({
      loanCategory: l.loanCategory,
      loanNature: l.loanNature || '',
      loanAmount: formatINR(l.loanAmount),
      emi: l.emi ? formatINR(l.emi) : 'To be confirmed by lender',
      bankName: l.bankName || 'Not specified',
      remarks: l.remarks || '',
    })),
    linkedProperties,
    promoterBorrowerDetails: propDoc.promoterBorrowerDetails || '',
    natureOfLoanNarrative: propDoc.natureOfLoanNarrative || '',
    notes: propDoc.notes || '',
    documentChecklist: (propDoc.documentChecklist || []).map((c) => ({
      categoryLabel: c.categoryLabel,
      applicableTo: c.applicableTo || '',
      status: c.status,
      remarks: c.remarks || '',
    })),
  };
}

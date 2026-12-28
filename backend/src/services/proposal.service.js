import mongoose from 'mongoose';
import {
  LoanProposal,
  ProposalProperty,
  Property,
  MasterData,
  DocumentRecord,
} from '../models/index.js';
import { runInTransaction } from '../database/connection.js';
import { generateNextNumber } from './sequence.service.js';
import { upsertOrCreateParty } from './party.service.js';
import { createRecordVersion } from './version.service.js';
import { recordAuditEvent } from './audit.service.js';
import { serializeProperty } from './property.service.js';
import {
  encryptSensitiveField,
  decryptSensitiveField,
  normalizePAN,
  maskPAN,
  computePanBlindIndex,
  normalizeAadhaar,
  maskAadhaar,
} from '../security/encryption/fieldCrypto.js';
import { toDecimal128, decimalToString, sumDecimals } from '../utils/decimal.js';
import {
  normalizeName,
  phoneticNormalizeIndianName,
  normalizeMobile,
  escapeRegex,
} from '../utils/normalize.js';
import {
  normalizeGstin,
  normalizePan,
  PAN_REGEX,
  validateAadhaarLast4,
  validateGstin,
  validatePan,
} from '../utils/indianValidators.js';
import {
  APPLICABILITY,
  AUDIT_ACTIONS,
  INFORMATION_STATUS,
  PARTY_ROLES,
  ROLES,
  YEAR_CLASSIFICATION,
} from '../constants/index.js';
import { getEnv } from '../config/env.js';
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../utils/errors.js';

/**
 * Strips encrypted blobs from KYC records before returning in standard API responses.
 */
export function serializeProposal(doc, extra = {}) {
  if (!doc) return null;
  const plain = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };

  const sanitizedKyc = (plain.kycRecords || []).map((k) => {
    const hasPanCipher = Boolean(k.panEncrypted?.ciphertext);
    const hasAadhaarCipher = Boolean(k.aadhaarEncrypted?.ciphertext);
    return {
      _id: k._id,
      partyId: k.partyId,
      partyRole: k.partyRole,
      partyLabel: k.partyLabel,
      panStatus: k.panStatus,
      panApplicability: k.panApplicability,
      panMasked: k.panMasked || '',
      hasStoredPan: hasPanCipher,
      panDocumentIds: k.panDocumentIds || [],
      panRemarks: k.panRemarks || '',
      aadhaarStatus: k.aadhaarStatus,
      aadhaarApplicability: k.aadhaarApplicability,
      aadhaarMasked: k.aadhaarMasked || '',
      hasStoredAadhaar: hasAadhaarCipher,
      aadhaarDocumentIds: k.aadhaarDocumentIds || [],
      aadhaarRemarks: k.aadhaarRemarks || '',
    };
  });

  const existingLoans = (plain.existingLoans || []).map((l) => ({
    ...l,
    loanAmount: decimalToString(l.loanAmount),
    emi: decimalToString(l.emi),
  }));

  const totalExistingLoanAmount = sumDecimals(existingLoans.map((l) => l.loanAmount));
  const totalExistingEmi = sumDecimals(existingLoans.map((l) => l.emi));

  return {
    ...plain,
    id: String(plain._id),
    requestedLoanAmount: decimalToString(plain.requestedLoanAmount),
    kycRecords: sanitizedKyc,
    existingLoans,
    totalExistingLoanAmount,
    totalExistingEmi,
    ...extra,
  };
}

async function processKycInputs(
  kycInputs = [],
  existingKycRecords = [],
  { allowIncompleteDraft = false } = {}
) {
  const env = getEnv();
  const existingMap = new Map(existingKycRecords.map((k) => [String(k._id), k]));
  const result = [];

  for (const item of kycInputs) {
    const prev = item._id ? existingMap.get(String(item._id)) : null;

    let panMasked = prev?.panMasked || '';
    let panBlindIndex = prev?.panBlindIndex || null;
    let panEncrypted = prev?.panEncrypted || null;

    if (item.panNumber !== undefined && String(item.panNumber).trim() !== '') {
      const panCheck = validatePan(item.panNumber, item.partyRole);
      if (!panCheck.formatValid) {
        if (!allowIncompleteDraft) {
          throw new ValidationError(`Invalid PAN format for ${item.partyLabel || item.partyRole}.`);
        }
      } else {
        const normPan = panCheck.normalized;
        panMasked = maskPAN(normPan);
        panBlindIndex = computePanBlindIndex(normPan);
        panEncrypted = await encryptSensitiveField(normPan);
      }
    } else if (item.clearPan) {
      panMasked = '';
      panBlindIndex = null;
      panEncrypted = null;
    }

    let aadhaarMasked = prev?.aadhaarMasked || '';
    let aadhaarEncrypted = prev?.aadhaarEncrypted || null;

    // Firm/Company does not have an Aadhaar number
    if (item.partyRole === PARTY_ROLES.FIRM_COMPANY) {
      aadhaarMasked = '';
      aadhaarEncrypted = null;
    } else if (item.aadhaarNumber !== undefined && String(item.aadhaarNumber).trim() !== '') {
      const digits = normalizeAadhaar(item.aadhaarNumber);
      const last4Check = validateAadhaarLast4(item.aadhaarNumber);
      if (last4Check.valid) {
        aadhaarMasked = maskAadhaar(last4Check.normalized);
      } else if (env.ALLOW_FULL_AADHAAR_STORAGE && digits.length === 12) {
        aadhaarMasked = maskAadhaar(digits);
        aadhaarEncrypted = await encryptSensitiveField(digits);
      } else if (!allowIncompleteDraft) {
        throw new ValidationError(last4Check.message || 'Enter the last 4 numeric digits of Aadhaar.');
      }
    } else if (item.clearAadhaar) {
      aadhaarMasked = '';
      aadhaarEncrypted = null;
    }

    result.push({
      ...(item._id ? { _id: item._id } : {}),
      partyId: item.partyId || null,
      partyRole: item.partyRole,
      partyLabel: String(item.partyLabel || '').trim(),
      panStatus: item.panStatus || INFORMATION_STATUS.NOT_PROVIDED,
      panApplicability: item.panApplicability || APPLICABILITY.APPLICABLE,
      panMasked,
      panBlindIndex,
      panEncrypted,
      panDocumentIds: item.panDocumentIds || prev?.panDocumentIds || [],
      panRemarks: String(item.panRemarks || '').trim(),
      aadhaarStatus:
        item.partyRole === PARTY_ROLES.FIRM_COMPANY
          ? INFORMATION_STATUS.NOT_PROVIDED
          : item.aadhaarStatus || INFORMATION_STATUS.NOT_PROVIDED,
      aadhaarApplicability:
        item.partyRole === PARTY_ROLES.FIRM_COMPANY
          ? APPLICABILITY.NOT_APPLICABLE
          : item.aadhaarApplicability || APPLICABILITY.NOT_CONFIRMED,
      aadhaarMasked,
      aadhaarEncrypted,
      aadhaarDocumentIds: item.aadhaarDocumentIds || prev?.aadhaarDocumentIds || [],
      aadhaarRemarks: String(item.aadhaarRemarks || '').trim(),
    });
  }

  return result;
}

function buildItrRecords(itrInputs = []) {
  return itrInputs.map((row) => ({
    ...(row._id ? { _id: row._id } : {}),
    partyId: row.partyId || null,
    partyRole: row.partyRole,
    partyLabel: String(row.partyLabel || '').trim(),
    yearLabel: String(row.yearLabel || '').trim(),
    yearClassification: row.yearClassification || YEAR_CLASSIFICATION.NOT_CONFIRMED,
    status: row.status || INFORMATION_STATUS.NOT_PROVIDED,
    applicability: row.applicability || APPLICABILITY.APPLICABLE,
    documentIds: row.documentIds || [],
    remarks: String(row.remarks || '').trim(),
  }));
}

function buildGstRecords(gstInputs = [], { allowIncompleteDraft = false } = {}) {
  return gstInputs.map((g) => {
    const gstin = normalizeGstin(g.gstin);
    if (gstin && !allowIncompleteDraft) {
      const gstCheck = validateGstin(gstin);
      if (!gstCheck.valid) {
        throw new ValidationError(gstCheck.message);
      }
    }
    return {
      ...(g._id ? { _id: g._id } : {}),
      applicability: g.applicability || APPLICABILITY.NOT_CONFIRMED,
      registrationStatus: g.registrationStatus || INFORMATION_STATUS.NOT_PROVIDED,
      gstin,
      registeredBusinessName: String(g.registeredBusinessName || '').trim(),
      documentIds: g.documentIds || [],
      remarks: String(g.remarks || '').trim(),
    };
  });
}

function buildExistingLoans(loanInputs = []) {
  return loanInputs.map((l) => {
    const emiDec = toDecimal128(l.emi);
    return {
      ...(l._id ? { _id: l._id } : {}),
      loanCategory: l.loanCategory || 'EXISTING_OBLIGATION',
      loanNature: String(l.loanNature || '').trim(),
      loanAmount: toDecimal128(l.loanAmount),
      emi: emiDec,
      emiStatus: emiDec !== null ? 'KNOWN' : l.emiStatus || 'TO_BE_CONFIRMED_BY_LENDER',
      bankId: l.bankId || null,
      bankName: String(l.bankName || '').trim(),
      remarks: String(l.remarks || '').trim(),
    };
  });
}

function buildChecklist(items = []) {
  return items.map((c) => ({
    ...(c._id ? { _id: c._id } : {}),
    categoryId: c.categoryId || null,
    categoryLabel: String(c.categoryLabel || 'Supporting Document').trim(),
    applicableTo: String(c.applicableTo || '').trim(),
    status: c.status || INFORMATION_STATUS.NOT_PROVIDED,
    applicability: c.applicability || APPLICABILITY.APPLICABLE,
    documentIds: c.documentIds || [],
    dateReceived: c.dateReceived ? new Date(c.dateReceived) : null,
    remarks: String(c.remarks || '').trim(),
  }));
}

export async function createProposal(payload, actor, req) {
  if (payload.recordStatus !== 'DRAFT') {
    if (!payload.borrower?.name?.trim() && !payload.borrower?.partyId) {
      throw new ValidationError('Borrower name is required to save an active loan proposal.');
    }
  }

  return runInTransaction(async (session) => {
    const isDraft = payload.recordStatus === 'DRAFT';
    const proposalNumber = await generateNextNumber('RPRG/LP', { session });

    const borrowerParty = payload.borrower
      ? await upsertOrCreateParty(payload.borrower, actor.id, session, { strictMobile: !isDraft })
      : null;

    const referenceParty = payload.reference
      ? await upsertOrCreateParty(payload.reference, actor.id, session, { strictMobile: !isDraft })
      : null;

    const parties = [];
    if (borrowerParty) {
      parties.push({ partyId: borrowerParty._id, role: PARTY_ROLES.APPLICANT });
    }
    for (const p of payload.additionalParties || []) {
      const party = await upsertOrCreateParty(p, actor.id, session, { strictMobile: !isDraft });
      if (party) {
        parties.push({ partyId: party._id, role: p.role || PARTY_ROLES.CO_APPLICANT });
      }
    }

    let borrowerTypeLabel = payload.borrowerTypeLabel || '';
    if (payload.borrowerTypeId) {
      const m = await MasterData.findById(payload.borrowerTypeId).session(session).lean();
      if (m) borrowerTypeLabel = m.label;
    }

    let loanTypeLabel = payload.loanTypeLabel || '';
    if (payload.loanTypeId) {
      const m = await MasterData.findById(payload.loanTypeId).session(session).lean();
      if (m) loanTypeLabel = m.label;
    }

    let bankName = payload.bankName || '';
    if (payload.bankId) {
      const m = await MasterData.findById(payload.bankId).session(session).lean();
      if (m) bankName = m.label;
    }

    const kycRecords = await processKycInputs(payload.kycRecords || [], [], { allowIncompleteDraft: isDraft });
    const itrRecords = buildItrRecords(payload.itrRecords || []);
    const gstRecords = buildGstRecords(payload.gstRecords || [], { allowIncompleteDraft: isDraft });
    const existingLoans = buildExistingLoans(payload.existingLoans || []);
    const documentChecklist = buildChecklist(payload.documentChecklist || []);

    const docPayload = {
      proposalNumber,
      proposalDate: payload.proposalDate ? new Date(payload.proposalDate) : new Date(),
      borrowerPartyId: borrowerParty?._id || null,
      borrowerSearchName: borrowerParty?.normalizedName || '',
      borrowerPhoneticName: borrowerParty?.phoneticName || '',
      borrowerSearchMobile: borrowerParty?.normalizedMobile || '',
      referencePartyId: referenceParty?._id || null,
      referenceSearchName: referenceParty?.normalizedName || '',
      borrowerTypeId: payload.borrowerTypeId || null,
      borrowerTypeLabel,
      parties,
      kycRecords,
      itrRecords,
      gstRecords,
      loanTypeId: payload.loanTypeId || null,
      loanTypeLabel,
      requestedLoanAmount: toDecimal128(payload.requestedLoanAmount),
      bankId: payload.bankId || null,
      bankName,
      existingLoans,
      promoterBorrowerDetails: String(payload.promoterBorrowerDetails || '').trim(),
      natureOfLoanNarrative: String(payload.natureOfLoanNarrative || '').trim(),
      notes: String(payload.notes || '').trim(),
      documentChecklist,
      statusId: payload.statusId || null,
      status: payload.status || (payload.recordStatus === 'DRAFT' ? 'Draft' : 'Information Collection'),
      recordStatus: payload.recordStatus || 'ACTIVE',
      version: 1,
      createdBy: actor.id,
      updatedBy: actor.id,
    };

    const [created] = await LoanProposal.create([docPayload], { session });

    // Link initial properties if provided
    for (const propId of payload.propertyIds || []) {
      const prop = await Property.findOne({ _id: propId, deletedAt: null }).session(session);
      if (!prop) throw new NotFoundError(`Property ${propId} not found or archived.`);
      await ProposalProperty.create(
        [
          {
            proposalId: created._id,
            propertyId: prop._id,
            linkedBy: actor.id,
            linkedAt: new Date(),
          },
        ],
        { session }
      );
    }

    await createRecordVersion({
      resourceType: 'PROPOSAL',
      resourceId: created._id,
      resourceNumber: created.proposalNumber,
      version: 1,
      currentDoc: created,
      changeSummary: 'Loan proposal created',
      modifiedBy: actor.id,
      session,
    });

    await recordAuditEvent({
      actor,
      action: AUDIT_ACTIONS.CREATE,
      resourceType: 'PROPOSAL',
      resourceId: created._id,
      resourceNumber: created.proposalNumber,
      description: `Created loan proposal ${created.proposalNumber}`,
      req,
      session,
    });

    return serializeProposal(created);
  });
}

const PROPOSAL_SORT_FIELDS = new Set([
  'updatedAt',
  'createdAt',
  'proposalDate',
  'proposalNumber',
  'requestedLoanAmount',
  'status',
]);

export async function listProposals(query, scopeFilter = {}) {
  const {
    search,
    status,
    loanTypeId,
    bankId,
    fromDate,
    toDate,
    minAmount,
    maxAmount,
    docCompletion,
    recordStatus,
    page = 1,
    limit = 20,
    sortBy = 'updatedAt',
    sortOrder = 'desc',
  } = query;

  const filter = { deletedAt: null, ...scopeFilter };

  if (status) filter.status = status;
  if (recordStatus) filter.recordStatus = recordStatus;
  if (loanTypeId) filter.loanTypeId = new mongoose.Types.ObjectId(loanTypeId);
  if (bankId) filter.bankId = new mongoose.Types.ObjectId(bankId);

  if (fromDate || toDate) {
    filter.proposalDate = {};
    if (fromDate) filter.proposalDate.$gte = new Date(fromDate);
    if (toDate) filter.proposalDate.$lte = new Date(toDate);
  }

  if (minAmount || maxAmount) {
    filter.requestedLoanAmount = {};
    if (minAmount) filter.requestedLoanAmount.$gte = toDecimal128(minAmount);
    if (maxAmount) filter.requestedLoanAmount.$lte = toDecimal128(maxAmount);
  }

  if (docCompletion === 'PENDING') {
    filter['documentChecklist.status'] = { $in: [INFORMATION_STATUS.PENDING, INFORMATION_STATUS.NOT_PROVIDED] };
  } else if (docCompletion === 'COMPLETE') {
    filter.documentChecklist = { $ne: [] };
    filter['documentChecklist.status'] = { $nin: [INFORMATION_STATUS.PENDING, INFORMATION_STATUS.NOT_PROVIDED] };
  }

  if (search) {
    const safe = escapeRegex(search.trim());
    const phonetic = escapeRegex(phoneticNormalizeIndianName(search));
    const normMob = normalizeMobile(search);
    filter.$or = [
      { proposalNumber: { $regex: safe, $options: 'i' } },
      { borrowerSearchName: { $regex: escapeRegex(normalizeName(search)), $options: 'i' } },
      ...(phonetic ? [{ borrowerPhoneticName: { $regex: phonetic, $options: 'i' } }] : []),
      ...(normMob ? [{ borrowerSearchMobile: { $regex: escapeRegex(normMob) } }] : []),
      { referenceSearchName: { $regex: escapeRegex(normalizeName(search)), $options: 'i' } },
    ];
  }

  const safeSort = PROPOSAL_SORT_FIELDS.has(sortBy) ? sortBy : 'updatedAt';
  const dir = sortOrder === 'asc' ? 1 : -1;
  const skip = (page - 1) * limit;

  const [rows, total] = await Promise.all([
    LoanProposal.find(filter)
      .sort({ [safeSort]: dir })
      .skip(skip)
      .limit(limit)
      .populate('borrowerPartyId', 'name mobile email fullAddressText')
      .populate('referencePartyId', 'name mobile email')
      .lean(),
    LoanProposal.countDocuments(filter),
  ]);

  const propIds = rows.map((r) => r._id);
  const linkCounts = await ProposalProperty.aggregate([
    { $match: { proposalId: { $in: propIds }, deletedAt: null } },
    { $group: { _id: '$proposalId', count: { $sum: 1 } } },
  ]);
  const countMap = new Map(linkCounts.map((c) => [String(c._id), c.count]));

  const items = rows.map((r) =>
    serializeProposal(r, {
      linkedPropertyCount: countMap.get(String(r._id)) || 0,
    })
  );

  return { items, total, page, limit };
}

export async function getProposalById(id, actor = null, req = null, { auditView = true } = {}) {
  const doc = await LoanProposal.findOne({ _id: id, deletedAt: null })
    .populate('borrowerPartyId')
    .populate('referencePartyId')
    .populate('parties.partyId')
    .populate('createdBy', 'fullName email role')
    .populate('updatedBy', 'fullName email role')
    .lean();

  if (!doc) throw new NotFoundError('Loan proposal not found.');

  const [links, docCount] = await Promise.all([
    ProposalProperty.find({ proposalId: doc._id, deletedAt: null })
      .populate({
        path: 'propertyId',
        match: { deletedAt: null },
        populate: { path: 'owners.partyId', select: 'name mobile' },
      })
      .lean(),
    DocumentRecord.countDocuments({ resourceType: 'PROPOSAL', resourceId: doc._id, deletedAt: null }),
  ]);

  const linkedProperties = links
    .filter((l) => l.propertyId)
    .map((l) => ({
      linkId: String(l._id),
      linkedAt: l.linkedAt,
      remarks: l.remarks,
      property: serializeProperty(l.propertyId),
    }));

  if (auditView && actor) {
    await recordAuditEvent({
      actor,
      action: AUDIT_ACTIONS.VIEW,
      resourceType: 'PROPOSAL',
      resourceId: doc._id,
      resourceNumber: doc.proposalNumber,
      description: `Viewed loan proposal ${doc.proposalNumber}`,
      req,
    });
  }

  return serializeProposal(doc, {
    linkedProperties,
    linkedPropertyCount: linkedProperties.length,
    documentCount: docCount,
  });
}

export async function updateProposal(id, payload, actor, req) {
  const expectedVersion = Number(payload.version);
  if (!expectedVersion || Number.isNaN(expectedVersion)) {
    throw new BadRequestError('Expected record version is required for updates.');
  }

  return runInTransaction(async (session) => {
    const existing = await LoanProposal.findOne({ _id: id, deletedAt: null }).session(session);
    if (!existing) throw new NotFoundError('Loan proposal not found.');

    if (existing.version !== expectedVersion) {
      throw new ConflictError(
        'This record has been modified by another user.',
        'VERSION_CONFLICT',
        { currentVersion: existing.version }
      );
    }

    const previousSnapshot = existing.toObject();
    const isDraft = (payload.recordStatus || existing.recordStatus) === 'DRAFT';
    const updateSet = { updatedBy: actor.id };

    if (payload.proposalDate !== undefined) updateSet.proposalDate = new Date(payload.proposalDate);
    if (payload.borrower !== undefined) {
      const b = await upsertOrCreateParty(payload.borrower, actor.id, session, { strictMobile: !isDraft });
      updateSet.borrowerPartyId = b?._id || null;
      updateSet.borrowerSearchName = b?.normalizedName || '';
      updateSet.borrowerPhoneticName = b?.phoneticName || '';
      updateSet.borrowerSearchMobile = b?.normalizedMobile || '';
    }
    if (payload.reference !== undefined) {
      const r = await upsertOrCreateParty(payload.reference, actor.id, session, { strictMobile: !isDraft });
      updateSet.referencePartyId = r?._id || null;
      updateSet.referenceSearchName = r?.normalizedName || '';
    }
    if (payload.additionalParties !== undefined) {
      const parties = [];
      if (updateSet.borrowerPartyId || existing.borrowerPartyId) {
        parties.push({
          partyId: updateSet.borrowerPartyId || existing.borrowerPartyId,
          role: PARTY_ROLES.APPLICANT,
        });
      }
      for (const p of payload.additionalParties) {
        const party = await upsertOrCreateParty(p, actor.id, session, { strictMobile: !isDraft });
        if (party) {
          parties.push({ partyId: party._id, role: p.role || PARTY_ROLES.CO_APPLICANT });
        }
      }
      updateSet.parties = parties;
    }

    if (payload.borrowerTypeId !== undefined) {
      updateSet.borrowerTypeId = payload.borrowerTypeId || null;
      if (payload.borrowerTypeId) {
        const m = await MasterData.findById(payload.borrowerTypeId).session(session).lean();
        updateSet.borrowerTypeLabel = m?.label || '';
      } else {
        updateSet.borrowerTypeLabel = '';
      }
    }
    if (payload.loanTypeId !== undefined) {
      updateSet.loanTypeId = payload.loanTypeId || null;
      if (payload.loanTypeId) {
        const m = await MasterData.findById(payload.loanTypeId).session(session).lean();
        updateSet.loanTypeLabel = m?.label || '';
      } else {
        updateSet.loanTypeLabel = '';
      }
    }
    if (payload.bankId !== undefined) {
      updateSet.bankId = payload.bankId || null;
      if (payload.bankId) {
        const m = await MasterData.findById(payload.bankId).session(session).lean();
        updateSet.bankName = m?.label || '';
      } else {
        updateSet.bankName = payload.bankName || '';
      }
    } else if (payload.bankName !== undefined) {
      updateSet.bankName = String(payload.bankName).trim();
    }

    if (payload.requestedLoanAmount !== undefined) {
      updateSet.requestedLoanAmount = toDecimal128(payload.requestedLoanAmount);
    }
    if (payload.kycRecords !== undefined) {
      updateSet.kycRecords = await processKycInputs(payload.kycRecords, existing.kycRecords || [], {
        allowIncompleteDraft: isDraft,
      });
    }
    if (payload.itrRecords !== undefined) {
      updateSet.itrRecords = buildItrRecords(payload.itrRecords);
    }
    if (payload.gstRecords !== undefined) {
      updateSet.gstRecords = buildGstRecords(payload.gstRecords, { allowIncompleteDraft: isDraft });
    }
    if (payload.existingLoans !== undefined) {
      updateSet.existingLoans = buildExistingLoans(payload.existingLoans);
    }
    if (payload.promoterBorrowerDetails !== undefined) {
      updateSet.promoterBorrowerDetails = String(payload.promoterBorrowerDetails).trim();
    }
    if (payload.natureOfLoanNarrative !== undefined) {
      updateSet.natureOfLoanNarrative = String(payload.natureOfLoanNarrative).trim();
    }
    if (payload.notes !== undefined) {
      updateSet.notes = String(payload.notes).trim();
    }
    if (payload.documentChecklist !== undefined) {
      updateSet.documentChecklist = buildChecklist(payload.documentChecklist);
    }
    if (payload.status !== undefined) updateSet.status = payload.status;
    if (payload.statusId !== undefined) updateSet.statusId = payload.statusId || null;
    if (payload.recordStatus !== undefined) updateSet.recordStatus = payload.recordStatus;

    const updated = await LoanProposal.findOneAndUpdate(
      { _id: id, version: expectedVersion, deletedAt: null },
      { $set: updateSet, $inc: { version: 1 } },
      { new: true, session }
    );

    if (!updated) {
      const fresh = await LoanProposal.findById(id).session(session).lean();
      throw new ConflictError(
        'This record has been modified by another user.',
        'VERSION_CONFLICT',
        { currentVersion: fresh?.version }
      );
    }

    await createRecordVersion({
      resourceType: 'PROPOSAL',
      resourceId: updated._id,
      resourceNumber: updated.proposalNumber,
      version: updated.version,
      previousDoc: previousSnapshot,
      currentDoc: updated,
      changeSummary: payload.changeSummary || '',
      modifiedBy: actor.id,
      session,
    });

    await recordAuditEvent({
      actor,
      action: AUDIT_ACTIONS.UPDATE,
      resourceType: 'PROPOSAL',
      resourceId: updated._id,
      resourceNumber: updated.proposalNumber,
      description: `Updated loan proposal ${updated.proposalNumber} to v${updated.version}`,
      req,
      session,
    });

    return serializeProposal(updated);
  });
}

export async function linkPropertyToProposal(proposalId, { propertyId, remarks = '' }, actor, req) {
  const [proposal, property] = await Promise.all([
    LoanProposal.findOne({ _id: proposalId, deletedAt: null }),
    Property.findOne({ _id: propertyId, deletedAt: null }),
  ]);

  if (!proposal) throw new NotFoundError('Loan proposal not found.');
  if (!property) throw new NotFoundError('Property not found.');

  const existing = await ProposalProperty.findOne({
    proposalId: proposal._id,
    propertyId: property._id,
    deletedAt: null,
  });

  if (existing) {
    throw new ConflictError('This property is already linked to the loan proposal.', 'DUPLICATE_LINK');
  }

  const link = await ProposalProperty.create({
    proposalId: proposal._id,
    propertyId: property._id,
    linkedBy: actor.id,
    linkedAt: new Date(),
    remarks: String(remarks || '').trim(),
  });

  await recordAuditEvent({
    actor,
    action: AUDIT_ACTIONS.LINK_PROPERTY,
    resourceType: 'PROPOSAL',
    resourceId: proposal._id,
    resourceNumber: proposal.proposalNumber,
    description: `Linked property ${property.propertyNumber} to proposal ${proposal.proposalNumber}`,
    changes: { propertyId: String(property._id), propertyNumber: property.propertyNumber },
    req,
  });

  return link;
}

export async function unlinkPropertyFromProposal(proposalId, propertyId, actor, req) {
  const link = await ProposalProperty.findOne({
    proposalId,
    propertyId,
    deletedAt: null,
  });

  if (!link) {
    throw new NotFoundError('Active property link not found for this proposal.');
  }

  link.deletedAt = new Date();
  link.deletedBy = actor.id;
  await link.save();

  const [proposal, property] = await Promise.all([
    LoanProposal.findById(proposalId).select('proposalNumber').lean(),
    Property.findById(propertyId).select('propertyNumber').lean(),
  ]);

  await recordAuditEvent({
    actor,
    action: AUDIT_ACTIONS.UNLINK_PROPERTY,
    resourceType: 'PROPOSAL',
    resourceId: proposalId,
    resourceNumber: proposal?.proposalNumber || '',
    description: `Unlinked property ${property?.propertyNumber || propertyId} from proposal ${proposal?.proposalNumber || proposalId}`,
    req,
  });

  return { unlinked: true };
}

export async function revealKycField({ proposalId, kycRecordId, field, reason }, actor, req) {
  if (!reason || String(reason).trim().length < 5) {
    throw new ValidationError('A documented reason (at least 5 characters) is required to reveal sensitive KYC data.');
  }

  /* MFA step-up check temporarily disabled while MFA is turned off:
  // Require recent MFA step-up verification within last 15 minutes
  const stepUpAgeMs = actor.lastStepUpAt ? Date.now() - new Date(actor.lastStepUpAt).getTime() : Infinity;
  if (stepUpAgeMs > 15 * 60 * 1000) {
    throw new ForbiddenError('Recent MFA verification is required before revealing sensitive KYC data.', 'STEP_UP_REQUIRED');
  }
  */

  const proposal = await LoanProposal.findOne({ _id: proposalId, deletedAt: null }).lean();
  if (!proposal) throw new NotFoundError('Loan proposal not found.');

  const kyc = (proposal.kycRecords || []).find((k) => String(k._id) === String(kycRecordId));
  if (!kyc) throw new NotFoundError('KYC record entry not found.');

  let revealedValue = null;
  if (field === 'PAN') {
    if (!kyc.panEncrypted?.ciphertext) {
      throw new NotFoundError('No encrypted PAN value is stored on this entry.');
    }
    revealedValue = await decryptSensitiveField(kyc.panEncrypted);
  } else if (field === 'AADHAAR') {
    if (!kyc.aadhaarEncrypted?.ciphertext) {
      throw new NotFoundError('Full Aadhaar is not stored on this entry.');
    }
    revealedValue = await decryptSensitiveField(kyc.aadhaarEncrypted);
  } else {
    throw new BadRequestError('Unsupported KYC reveal field.');
  }

  await recordAuditEvent({
    actor,
    action: AUDIT_ACTIONS.REVEAL_KYC,
    resourceType: 'PROPOSAL',
    resourceId: proposal._id,
    resourceNumber: proposal.proposalNumber,
    description: `Revealed ${field} for ${kyc.partyRole} on ${proposal.proposalNumber}. Reason: ${String(reason).trim()}`,
    req,
  });

  return {
    field,
    value: revealedValue,
    partyRole: kyc.partyRole,
  };
}

export async function searchProposalsByPan(panInput, actor, req) {
  const norm = normalizePan(panInput) || normalizePAN(panInput);
  if (!PAN_REGEX.test(norm)) {
    throw new ValidationError('Provide a valid 10-character PAN for exact search.');
  }
  const blindIndex = computePanBlindIndex(norm);
  const proposals = await LoanProposal.find({
    deletedAt: null,
    'kycRecords.panBlindIndex': blindIndex,
  })
    .populate('borrowerPartyId', 'name mobile')
    .limit(20)
    .lean();

  await recordAuditEvent({
    actor,
    action: AUDIT_ACTIONS.SEARCH,
    resourceType: 'KYC_PAN',
    description: `Executed authorized exact PAN blind-index search (${proposals.length} match(es))`,
    req,
  });

  return proposals.map((p) => serializeProposal(p));
}

export async function archiveProposal(id, { reason }, actor, req) {
  const existing = await LoanProposal.findOne({ _id: id, deletedAt: null });
  if (!existing) throw new NotFoundError('Loan proposal not found.');

  existing.deletedAt = new Date();
  existing.deletedBy = actor.id;
  existing.deletionReason = String(reason || 'Archived by administrator').trim();
  existing.updatedBy = actor.id;
  await existing.save();

  await recordAuditEvent({
    actor,
    action: AUDIT_ACTIONS.ARCHIVE,
    resourceType: 'PROPOSAL',
    resourceId: existing._id,
    resourceNumber: existing.proposalNumber,
    description: `Archived loan proposal ${existing.proposalNumber}: ${existing.deletionReason}`,
    req,
  });

  return serializeProposal(existing);
}

/**
 * Discards an unfinished DRAFT proposal (creator or Super Admin only).
 * Strictly refuses to discard submitted ACTIVE records.
 */
export async function discardProposalDraft(id, actor, req) {
  const existing = await LoanProposal.findOne({ _id: id, deletedAt: null });
  if (!existing) throw new NotFoundError('Draft loan proposal not found.');

  if (existing.recordStatus !== 'DRAFT') {
    throw new ForbiddenError('Only unfinished drafts can be discarded.');
  }

  const isCreator = existing.createdBy && String(existing.createdBy) === String(actor.id);
  if (!isCreator && actor.role !== ROLES.SUPER_ADMIN) {
    throw new ForbiddenError('Only the draft creator or an administrator can discard this draft.');
  }

  existing.deletedAt = new Date();
  existing.deletedBy = actor.id;
  existing.deletionReason = 'Unfinished draft discarded by user';
  existing.updatedBy = actor.id;
  await existing.save();

  await ProposalProperty.updateMany(
    { proposalId: existing._id, deletedAt: null },
    { $set: { deletedAt: new Date(), deletedBy: actor.id } }
  );

  await recordAuditEvent({
    actor,
    action: AUDIT_ACTIONS.ARCHIVE,
    resourceType: 'PROPOSAL',
    resourceId: existing._id,
    resourceNumber: existing.proposalNumber,
    description: `Discarded unfinished draft ${existing.proposalNumber}`,
    req,
  });

  return { discarded: true, id: String(existing._id) };
}

export async function restoreProposal(id, actor, req) {
  const existing = await LoanProposal.findOne({ _id: id, deletedAt: { $ne: null } });
  if (!existing) throw new NotFoundError('Archived loan proposal not found.');

  existing.deletedAt = null;
  existing.deletedBy = null;
  existing.deletionReason = null;
  existing.updatedBy = actor.id;
  await existing.save();

  await recordAuditEvent({
    actor,
    action: AUDIT_ACTIONS.RESTORE,
    resourceType: 'PROPOSAL',
    resourceId: existing._id,
    resourceNumber: existing.proposalNumber,
    description: `Restored loan proposal ${existing.proposalNumber}`,
    req,
  });

  return serializeProposal(existing);
}

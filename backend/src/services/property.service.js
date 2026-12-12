import mongoose from 'mongoose';
import {
  Property,
  ProposalProperty,
  Location,
  MasterData,
  MediaFile,
  DocumentRecord,
} from '../models/index.js';
import { runInTransaction } from '../database/connection.js';
import { generateNextNumber } from './sequence.service.js';
import { upsertOrCreateParty } from './party.service.js';
import { createRecordVersion } from './version.service.js';
import { recordAuditEvent } from './audit.service.js';
import { toDecimal128, decimalToString } from '../utils/decimal.js';
import {
  normalizeName,
  normalizeMobile,
  normalizeSurveyNumber,
  escapeRegex,
  phoneticNormalizeIndianName,
} from '../utils/normalize.js';
import { AUDIT_ACTIONS, INFORMATION_STATUS, ROLES, VALUATION_BASIS } from '../constants/index.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  BadRequestError,
  ValidationError,
} from '../utils/errors.js';

function serializeValuation(v = {}) {
  return {
    amount: decimalToString(v?.amount),
    currency: v?.currency || 'INR',
    basis: v?.basis || VALUATION_BASIS.NOT_CONFIRMED,
    unit: v?.unit || '',
    valuationDate: v?.valuationDate || null,
    sourceRemarks: v?.sourceRemarks || '',
  };
}

export function serializeProperty(doc, extra = {}) {
  if (!doc) return null;
  const plain = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  return {
    ...plain,
    id: String(plain._id),
    parcels: (plain.parcels || []).map((p) => ({
      ...p,
      extent: decimalToString(p.extent),
    })),
    valuations: {
      ownerRate: serializeValuation(plain.valuations?.ownerRate),
      cardValue: serializeValuation(plain.valuations?.cardValue),
      marketValue: serializeValuation(plain.valuations?.marketValue),
    },
    ...extra,
  };
}

async function resolveParcels(parcelsInput = []) {
  const resolved = [];
  for (const row of parcelsInput) {
    let stateName = row.stateName || '';
    let districtName = row.districtName || '';
    let mandalName = row.mandalName || '';
    let villageName = row.villageName || '';

    const ids = [row.stateId, row.districtId, row.mandalId, row.villageId].filter(Boolean);
    if (ids.length > 0) {
      const locs = await Location.find({ _id: { $in: ids } }).lean();
      const map = new Map(locs.map((l) => [String(l._id), l]));
      if (row.stateId && map.has(String(row.stateId))) stateName = map.get(String(row.stateId)).name;
      if (row.districtId && map.has(String(row.districtId))) districtName = map.get(String(row.districtId)).name;
      if (row.mandalId && map.has(String(row.mandalId))) mandalName = map.get(String(row.mandalId)).name;
      if (row.villageId && map.has(String(row.villageId))) villageName = map.get(String(row.villageId)).name;
    }

    resolved.push({
      propertyDetails: String(row.propertyDetails || '').trim(),
      extent: toDecimal128(row.extent),
      extentUnit: row.extentUnit || 'ACRES',
      surveyNumber: String(row.surveyNumber || '').trim(),
      normalizedSurveyNumber: normalizeSurveyNumber(row.surveyNumber),
      stateId: row.stateId || null,
      stateName,
      districtId: row.districtId || null,
      districtName,
      mandalId: row.mandalId || null,
      mandalName,
      villageId: row.villageId || null,
      villageName,
    });
  }
  return resolved;
}

function buildValuationDoc(input = {}) {
  return {
    amount: toDecimal128(input.amount),
    currency: 'INR',
    basis: input.basis || VALUATION_BASIS.NOT_CONFIRMED,
    unit: input.unit || '',
    valuationDate: input.valuationDate ? new Date(input.valuationDate) : null,
    sourceRemarks: String(input.sourceRemarks || '').trim(),
  };
}

function buildLocationField(loc) {
  if (!loc || !Array.isArray(loc.coordinates) || loc.coordinates.length !== 2) {
    return undefined;
  }
  const [lng, lat] = loc.coordinates.map(Number);
  if (
    Number.isNaN(lng) ||
    Number.isNaN(lat) ||
    lng < -180 ||
    lng > 180 ||
    lat < -90 ||
    lat > 90 ||
    (lng === 0 && lat === 0)
  ) {
    throw new ValidationError('Invalid geographic coordinates.');
  }
  return {
    type: 'Point',
    coordinates: [lng, lat],
    confirmedAt: new Date(),
  };
}

export async function createProperty(payload, actor, req) {
  if (payload.recordStatus !== 'DRAFT') {
    if (!payload.description?.trim() && (!payload.parcels || payload.parcels.length === 0)) {
      throw new ValidationError('Provide property description or at least one land parcel before saving.');
    }
    if (!payload.owners || payload.owners.length === 0) {
      throw new ValidationError('At least one property owner is required to save an active property.');
    }
  }

  return runInTransaction(async (session) => {
    const isDraft = payload.recordStatus === 'DRAFT';
    const propertyNumber = await generateNextNumber('RPRG/PD', { session });

    const ownerDocs = [];
    const ownerSearchNames = [];
    const ownerSearchMobiles = [];

    for (const ownerInput of payload.owners || []) {
      const party = await upsertOrCreateParty(ownerInput, actor.id, session, { strictMobile: !isDraft });
      if (party) {
        ownerDocs.push({
          partyId: party._id,
          ownershipShare: String(ownerInput.ownershipShare || '').trim(),
        });
        ownerSearchNames.push(party.normalizedName, party.phoneticName);
        if (party.normalizedMobile) ownerSearchMobiles.push(party.normalizedMobile);
      }
    }

    const refParty = payload.reference
      ? await upsertOrCreateParty(payload.reference, actor.id, session, { strictMobile: !isDraft })
      : null;

    const parcels = await resolveParcels(payload.parcels || []);

    let propertyTypeLabel = payload.propertyTypeLabel || '';
    if (payload.propertyTypeId) {
      const m = await MasterData.findById(payload.propertyTypeId).session(session).lean();
      if (m) propertyTypeLabel = m.label;
    }

    let landUseLabel = payload.landUseLabel || '';
    if (payload.landUseId) {
      const m = await MasterData.findById(payload.landUseId).session(session).lean();
      if (m) landUseLabel = m.label;
    }

    const location = buildLocationField(payload.location);

    const docPayload = {
      propertyNumber,
      propertyDate: payload.propertyDate ? new Date(payload.propertyDate) : new Date(),
      description: String(payload.description || '').trim(),
      propertyTypeId: payload.propertyTypeId || null,
      propertyTypeLabel,
      owners: ownerDocs,
      ownerSearchNames: [...new Set(ownerSearchNames.filter(Boolean))],
      ownerSearchMobiles: [...new Set(ownerSearchMobiles.filter(Boolean))],
      referencePartyId: refParty?._id || null,
      referenceSearchName: refParty?.normalizedName || '',
      parcels,
      titleDetails: String(payload.titleDetails || '').trim(),
      transactionType: payload.transactionType || '',
      transactionOtherDetails: String(payload.transactionOtherDetails || '').trim(),
      landUseId: payload.landUseId || null,
      landUseLabel,
      landUseNotes: String(payload.landUseNotes || '').trim(),
      thirdPartyAgreements: {
        status: payload.thirdPartyAgreements?.status || INFORMATION_STATUS.NOT_PROVIDED,
        entries: payload.thirdPartyAgreements?.entries || [],
      },
      courtCases: {
        status: payload.courtCases?.status || INFORMATION_STATUS.NOT_PROVIDED,
        entries: payload.courtCases?.entries || [],
      },
      valuations: {
        ownerRate: buildValuationDoc(payload.valuations?.ownerRate),
        cardValue: buildValuationDoc(payload.valuations?.cardValue),
        marketValue: buildValuationDoc(payload.valuations?.marketValue),
      },
      otherIssuesStatus: payload.otherIssuesStatus || INFORMATION_STATUS.NOT_PROVIDED,
      otherIssues: String(payload.otherIssues || '').trim(),
      generalNotes: String(payload.generalNotes || '').trim(),
      landmark: String(payload.landmark || '').trim(),
      ...(location ? { location: { ...location, confirmedBy: actor.id } } : {}),
      recordStatus: payload.recordStatus || 'ACTIVE',
      duplicateOverrideReason: String(payload.duplicateOverrideReason || '').trim(),
      version: 1,
      createdBy: actor.id,
      updatedBy: actor.id,
    };

    const [created] = await Property.create([docPayload], { session });

    await createRecordVersion({
      resourceType: 'PROPERTY',
      resourceId: created._id,
      resourceNumber: created.propertyNumber,
      version: 1,
      currentDoc: created,
      changeSummary: 'Property registered',
      modifiedBy: actor.id,
      session,
    });

    await recordAuditEvent({
      actor,
      action: AUDIT_ACTIONS.CREATE,
      resourceType: 'PROPERTY',
      resourceId: created._id,
      resourceNumber: created.propertyNumber,
      description: `Registered property ${created.propertyNumber}`,
      req,
      session,
    });

    return serializeProperty(created);
  });
}

const PROPERTY_SORT_FIELDS = new Set([
  'updatedAt',
  'createdAt',
  'propertyDate',
  'propertyNumber',
  'valuations.marketValue.amount',
]);

export async function listProperties(query, scopeFilter = {}) {
  const {
    search,
    ownerName,
    propertyNumber,
    mobile,
    surveyNumber,
    stateId,
    districtId,
    mandalId,
    villageId,
    propertyTypeId,
    landUseId,
    transactionType,
    minMarketValue,
    maxMarketValue,
    fromDate,
    toDate,
    linkedStatus,
    recordStatus,
    page = 1,
    limit = 20,
    sortBy = 'updatedAt',
    sortOrder = 'desc',
  } = query;

  const filter = { deletedAt: null, ...scopeFilter };

  if (recordStatus) filter.recordStatus = recordStatus;
  if (propertyTypeId) filter.propertyTypeId = new mongoose.Types.ObjectId(propertyTypeId);
  if (landUseId) filter.landUseId = new mongoose.Types.ObjectId(landUseId);
  if (transactionType) filter.transactionType = transactionType;

  if (propertyNumber) {
    filter.propertyNumber = { $regex: escapeRegex(propertyNumber.trim()), $options: 'i' };
  }
  if (ownerName) {
    filter.ownerSearchNames = { $regex: escapeRegex(normalizeName(ownerName)), $options: 'i' };
  }
  if (mobile) {
    const norm = normalizeMobile(mobile);
    if (norm) filter.ownerSearchMobiles = { $regex: escapeRegex(norm) };
  }
  if (surveyNumber) {
    filter['parcels.normalizedSurveyNumber'] = {
      $regex: escapeRegex(normalizeSurveyNumber(surveyNumber)),
      $options: 'i',
    };
  }
  if (stateId) filter['parcels.stateId'] = new mongoose.Types.ObjectId(stateId);
  if (districtId) filter['parcels.districtId'] = new mongoose.Types.ObjectId(districtId);
  if (mandalId) filter['parcels.mandalId'] = new mongoose.Types.ObjectId(mandalId);
  if (villageId) filter['parcels.villageId'] = new mongoose.Types.ObjectId(villageId);

  if (minMarketValue || maxMarketValue) {
    filter['valuations.marketValue.amount'] = {};
    if (minMarketValue) filter['valuations.marketValue.amount'].$gte = toDecimal128(minMarketValue);
    if (maxMarketValue) filter['valuations.marketValue.amount'].$lte = toDecimal128(maxMarketValue);
  }

  if (fromDate || toDate) {
    filter.propertyDate = {};
    if (fromDate) filter.propertyDate.$gte = new Date(fromDate);
    if (toDate) filter.propertyDate.$lte = new Date(toDate);
  }

  if (search) {
    const safe = escapeRegex(search.trim());
    const phonetic = escapeRegex(phoneticNormalizeIndianName(search));
    const normMob = normalizeMobile(search);
    filter.$or = [
      { propertyNumber: { $regex: safe, $options: 'i' } },
      { description: { $regex: safe, $options: 'i' } },
      { landmark: { $regex: safe, $options: 'i' } },
      { ownerSearchNames: { $regex: safe, $options: 'i' } },
      ...(phonetic ? [{ ownerSearchNames: { $regex: phonetic, $options: 'i' } }] : []),
      ...(normMob ? [{ ownerSearchMobiles: { $regex: escapeRegex(normMob) } }] : []),
      { 'parcels.normalizedSurveyNumber': { $regex: escapeRegex(normalizeSurveyNumber(search)), $options: 'i' } },
      { 'parcels.villageName': { $regex: safe, $options: 'i' } },
      { 'parcels.mandalName': { $regex: safe, $options: 'i' } },
      { 'parcels.districtName': { $regex: safe, $options: 'i' } },
    ];
  }

  if (linkedStatus === 'LINKED' || linkedStatus === 'UNLINKED') {
    const linkedIds = await ProposalProperty.distinct('propertyId', { deletedAt: null });
    filter._id = linkedStatus === 'LINKED' ? { $in: linkedIds } : { $nin: linkedIds };
  }

  const safeSort = PROPERTY_SORT_FIELDS.has(sortBy) ? sortBy : 'updatedAt';
  const dir = sortOrder === 'asc' ? 1 : -1;
  const skip = (page - 1) * limit;

  const [rows, total] = await Promise.all([
    Property.find(filter)
      .sort({ [safeSort]: dir })
      .skip(skip)
      .limit(limit)
      .populate('owners.partyId', 'name mobile email fullAddressText')
      .populate('referencePartyId', 'name mobile email')
      .lean(),
    Property.countDocuments(filter),
  ]);

  const propIds = rows.map((r) => r._id);
  const linkCounts = await ProposalProperty.aggregate([
    { $match: { propertyId: { $in: propIds }, deletedAt: null } },
    { $group: { _id: '$propertyId', count: { $sum: 1 } } },
  ]);
  const countMap = new Map(linkCounts.map((c) => [String(c._id), c.count]));

  const items = rows.map((r) =>
    serializeProperty(r, {
      linkedProposalCount: countMap.get(String(r._id)) || 0,
    })
  );

  return { items, total, page, limit };
}

export async function getPropertyById(id, actor = null, req = null, { auditView = true } = {}) {
  const doc = await Property.findOne({ _id: id, deletedAt: null })
    .populate('owners.partyId')
    .populate('referencePartyId')
    .populate('createdBy', 'fullName email role')
    .populate('updatedBy', 'fullName email role')
    .lean();

  if (!doc) throw new NotFoundError('Property not found.');

  const [links, mediaCount, docCount] = await Promise.all([
    ProposalProperty.find({ propertyId: doc._id, deletedAt: null })
      .populate({
        path: 'proposalId',
        match: { deletedAt: null },
        select: 'proposalNumber proposalDate status requestedLoanAmount borrowerPartyId loanTypeLabel bankName',
        populate: { path: 'borrowerPartyId', select: 'name mobile' },
      })
      .lean(),
    MediaFile.countDocuments({ resourceType: 'PROPERTY', resourceId: doc._id, deletedAt: null }),
    DocumentRecord.countDocuments({ resourceType: 'PROPERTY', resourceId: doc._id, deletedAt: null }),
  ]);

  const linkedProposals = links
    .filter((l) => l.proposalId)
    .map((l) => ({
      linkId: String(l._id),
      linkedAt: l.linkedAt,
      remarks: l.remarks,
      proposal: {
        ...l.proposalId,
        id: String(l.proposalId._id),
        requestedLoanAmount: decimalToString(l.proposalId.requestedLoanAmount),
      },
    }));

  if (auditView && actor) {
    await recordAuditEvent({
      actor,
      action: AUDIT_ACTIONS.VIEW,
      resourceType: 'PROPERTY',
      resourceId: doc._id,
      resourceNumber: doc.propertyNumber,
      description: `Viewed property ${doc.propertyNumber}`,
      req,
    });
  }

  return serializeProperty(doc, {
    linkedProposals,
    linkedProposalCount: linkedProposals.length,
    mediaCount,
    documentCount: docCount,
  });
}

export async function updateProperty(id, payload, actor, req) {
  const expectedVersion = Number(payload.version);
  if (!expectedVersion || Number.isNaN(expectedVersion)) {
    throw new BadRequestError('Expected record version is required for updates.');
  }

  return runInTransaction(async (session) => {
    const existing = await Property.findOne({ _id: id, deletedAt: null }).session(session);
    if (!existing) throw new NotFoundError('Property not found.');

    if (existing.version !== expectedVersion) {
      throw new ConflictError(
        'This record has been modified by another user.',
        'VERSION_CONFLICT',
        { currentVersion: existing.version }
      );
    }

    const previousSnapshot = existing.toObject();
    const isDraft = (payload.recordStatus || existing.recordStatus) === 'DRAFT';

    const updateSet = {
      updatedBy: actor.id,
    };

    if (payload.propertyDate !== undefined) updateSet.propertyDate = new Date(payload.propertyDate);
    if (payload.description !== undefined) updateSet.description = String(payload.description).trim();
    if (payload.propertyTypeId !== undefined) {
      updateSet.propertyTypeId = payload.propertyTypeId || null;
      if (payload.propertyTypeId) {
        const m = await MasterData.findById(payload.propertyTypeId).session(session).lean();
        updateSet.propertyTypeLabel = m?.label || '';
      } else {
        updateSet.propertyTypeLabel = '';
      }
    }
    if (payload.owners !== undefined) {
      const ownerDocs = [];
      const ownerSearchNames = [];
      const ownerSearchMobiles = [];
      for (const ownerInput of payload.owners) {
        const party = await upsertOrCreateParty(ownerInput, actor.id, session, { strictMobile: !isDraft });
        if (party) {
          ownerDocs.push({
            partyId: party._id,
            ownershipShare: String(ownerInput.ownershipShare || '').trim(),
          });
          ownerSearchNames.push(party.normalizedName, party.phoneticName);
          if (party.normalizedMobile) ownerSearchMobiles.push(party.normalizedMobile);
        }
      }
      updateSet.owners = ownerDocs;
      updateSet.ownerSearchNames = [...new Set(ownerSearchNames.filter(Boolean))];
      updateSet.ownerSearchMobiles = [...new Set(ownerSearchMobiles.filter(Boolean))];
    }

    if (payload.reference !== undefined) {
      const refParty = payload.reference
        ? await upsertOrCreateParty(payload.reference, actor.id, session, { strictMobile: !isDraft })
        : null;
      updateSet.referencePartyId = refParty?._id || null;
      updateSet.referenceSearchName = refParty?.normalizedName || '';
    }

    if (payload.parcels !== undefined) {
      updateSet.parcels = await resolveParcels(payload.parcels);
    }
    if (payload.titleDetails !== undefined) updateSet.titleDetails = String(payload.titleDetails).trim();
    if (payload.transactionType !== undefined) updateSet.transactionType = payload.transactionType;
    if (payload.transactionOtherDetails !== undefined) {
      updateSet.transactionOtherDetails = String(payload.transactionOtherDetails).trim();
    }
    if (payload.landUseId !== undefined) {
      updateSet.landUseId = payload.landUseId || null;
      if (payload.landUseId) {
        const m = await MasterData.findById(payload.landUseId).session(session).lean();
        updateSet.landUseLabel = m?.label || '';
      } else {
        updateSet.landUseLabel = '';
      }
    }
    if (payload.landUseNotes !== undefined) updateSet.landUseNotes = String(payload.landUseNotes).trim();
    if (payload.thirdPartyAgreements !== undefined) {
      updateSet.thirdPartyAgreements = {
        status: payload.thirdPartyAgreements.status || INFORMATION_STATUS.NOT_PROVIDED,
        entries: payload.thirdPartyAgreements.entries || [],
      };
    }
    if (payload.courtCases !== undefined) {
      updateSet.courtCases = {
        status: payload.courtCases.status || INFORMATION_STATUS.NOT_PROVIDED,
        entries: payload.courtCases.entries || [],
      };
    }
    if (payload.valuations !== undefined) {
      updateSet.valuations = {
        ownerRate: buildValuationDoc(payload.valuations.ownerRate),
        cardValue: buildValuationDoc(payload.valuations.cardValue),
        marketValue: buildValuationDoc(payload.valuations.marketValue),
      };
    }
    if (payload.otherIssuesStatus !== undefined) updateSet.otherIssuesStatus = payload.otherIssuesStatus;
    if (payload.otherIssues !== undefined) updateSet.otherIssues = String(payload.otherIssues).trim();
    if (payload.generalNotes !== undefined) updateSet.generalNotes = String(payload.generalNotes).trim();
    if (payload.landmark !== undefined) updateSet.landmark = String(payload.landmark).trim();
    if (payload.recordStatus !== undefined) updateSet.recordStatus = payload.recordStatus;

    if (payload.location !== undefined) {
      const builtLoc = buildLocationField(payload.location);
      if (builtLoc) {
        updateSet.location = { ...builtLoc, confirmedBy: actor.id };
      }
    }

    const updated = await Property.findOneAndUpdate(
      { _id: id, version: expectedVersion, deletedAt: null },
      { $set: updateSet, $inc: { version: 1 } },
      { new: true, session }
    );

    if (!updated) {
      const fresh = await Property.findById(id).session(session).lean();
      throw new ConflictError(
        'This record has been modified by another user.',
        'VERSION_CONFLICT',
        { currentVersion: fresh?.version }
      );
    }

    await createRecordVersion({
      resourceType: 'PROPERTY',
      resourceId: updated._id,
      resourceNumber: updated.propertyNumber,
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
      resourceType: 'PROPERTY',
      resourceId: updated._id,
      resourceNumber: updated.propertyNumber,
      description: `Updated property ${updated.propertyNumber} to v${updated.version}`,
      req,
      session,
    });

    return serializeProperty(updated);
  });
}

export async function updatePropertyLocation(id, { latitude, longitude, expectedVersion }, actor, req) {
  const existing = await Property.findOne({ _id: id, deletedAt: null });
  if (!existing) throw new NotFoundError('Property not found.');

  const builtLoc = buildLocationField({ coordinates: [longitude, latitude] });
  return updateProperty(
    id,
    {
      version: expectedVersion || existing.version,
      location: builtLoc,
      changeSummary: 'Updated property geographic coordinates',
    },
    actor,
    req
  );
}

export async function checkPropertyDuplicates({
  excludePropertyId = null,
  parcels = [],
  owners = [],
  location = null,
}) {
  const surveyNumbers = parcels
    .map((p) => normalizeSurveyNumber(p.surveyNumber))
    .filter(Boolean);
  const villageIds = parcels.map((p) => p.villageId).filter(Boolean);
  const ownerNames = owners.map((o) => normalizeName(o.name)).filter(Boolean);
  const ownerMobiles = owners.map((o) => normalizeMobile(o.mobile)).filter(Boolean);

  const orClauses = [];
  if (surveyNumbers.length > 0) {
    orClauses.push({ 'parcels.normalizedSurveyNumber': { $in: surveyNumbers } });
  }
  if (ownerMobiles.length > 0) {
    orClauses.push({ ownerSearchMobiles: { $in: ownerMobiles } });
  }
  if (ownerNames.length > 0) {
    orClauses.push({ ownerSearchNames: { $in: ownerNames } });
  }
  if (villageIds.length > 0 && surveyNumbers.length > 0) {
    orClauses.push({ 'parcels.villageId': { $in: villageIds.map((v) => new mongoose.Types.ObjectId(v)) } });
  }

  if (orClauses.length === 0 && !location?.coordinates) {
    return [];
  }

  const filter = { deletedAt: null };
  if (excludePropertyId) {
    filter._id = { $ne: new mongoose.Types.ObjectId(excludePropertyId) };
  }
  if (orClauses.length > 0) {
    filter.$or = orClauses;
  }

  const candidates = await Property.find(filter)
    .limit(20)
    .populate('owners.partyId', 'name mobile')
    .lean();

  const candidateIds = candidates.map((c) => c._id);
  const links = await ProposalProperty.find({ propertyId: { $in: candidateIds }, deletedAt: null })
    .populate('proposalId', 'proposalNumber status')
    .lean();

  const linksByProp = new Map();
  for (const l of links) {
    const key = String(l.propertyId);
    if (!linksByProp.has(key)) linksByProp.set(key, []);
    if (l.proposalId) {
      linksByProp.get(key).push({
        id: String(l.proposalId._id),
        proposalNumber: l.proposalId.proposalNumber,
        status: l.proposalId.status,
      });
    }
  }

  const results = [];
  for (const cand of candidates) {
    const matchReasons = [];
    const candSurveys = (cand.parcels || []).map((p) => p.normalizedSurveyNumber).filter(Boolean);
    const sharedSurveys = surveyNumbers.filter((s) => candSurveys.includes(s));
    if (sharedSurveys.length > 0) {
      matchReasons.push(`Matching survey number(s): ${sharedSurveys.join(', ')}`);
    }

    const candVillages = (cand.parcels || []).map((p) => String(p.villageId || '')).filter(Boolean);
    const sharedVillages = villageIds.filter((v) => candVillages.includes(String(v)));
    if (sharedVillages.length > 0 && sharedSurveys.length > 0) {
      matchReasons.push('Same village and survey number');
    }

    const sharedMobiles = ownerMobiles.filter((m) => (cand.ownerSearchMobiles || []).includes(m));
    if (sharedMobiles.length > 0) {
      matchReasons.push('Matching owner mobile number');
    }

    const sharedNames = ownerNames.filter((n) => (cand.ownerSearchNames || []).includes(n));
    if (sharedNames.length > 0) {
      matchReasons.push('Matching owner name');
    }

    if (matchReasons.length > 0) {
      results.push({
        property: serializeProperty(cand),
        matchReasons,
        linkedProposals: linksByProp.get(String(cand._id)) || [],
      });
    }
  }

  return results;
}

export async function archiveProperty(id, { reason }, actor, req) {
  const existing = await Property.findOne({ _id: id, deletedAt: null });
  if (!existing) throw new NotFoundError('Property not found.');

  // Block archive if active proposal relationships exist (Section 26)
  const activeLinks = await ProposalProperty.find({ propertyId: existing._id, deletedAt: null })
    .populate({
      path: 'proposalId',
      match: { deletedAt: null },
      select: 'proposalNumber status',
    })
    .lean();

  const activeLinkedProposals = activeLinks.filter((l) => l.proposalId);
  if (activeLinkedProposals.length > 0) {
    throw new ConflictError(
      'Cannot archive a property linked to active loan proposals. Unlink it from active proposals first.',
      'PROPERTY_HAS_ACTIVE_LINKS',
      {
        linkedProposals: activeLinkedProposals.map((l) => ({
          id: String(l.proposalId._id),
          proposalNumber: l.proposalId.proposalNumber,
          status: l.proposalId.status,
        })),
      }
    );
  }

  existing.deletedAt = new Date();
  existing.deletedBy = actor.id;
  existing.deletionReason = String(reason || 'Archived by administrator').trim();
  existing.updatedBy = actor.id;
  await existing.save();

  await recordAuditEvent({
    actor,
    action: AUDIT_ACTIONS.ARCHIVE,
    resourceType: 'PROPERTY',
    resourceId: existing._id,
    resourceNumber: existing.propertyNumber,
    description: `Archived property ${existing.propertyNumber}: ${existing.deletionReason}`,
    req,
  });

  return serializeProperty(existing);
}

/**
 * Discards an unfinished DRAFT property registration (creator or Super Admin only).
 * Strictly refuses to discard submitted ACTIVE records.
 */
export async function discardPropertyDraft(id, actor, req) {
  const existing = await Property.findOne({ _id: id, deletedAt: null });
  if (!existing) throw new NotFoundError('Draft property not found.');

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

  await recordAuditEvent({
    actor,
    action: AUDIT_ACTIONS.ARCHIVE,
    resourceType: 'PROPERTY',
    resourceId: existing._id,
    resourceNumber: existing.propertyNumber,
    description: `Discarded unfinished property draft ${existing.propertyNumber}`,
    req,
  });

  return { discarded: true, id: String(existing._id) };
}

export async function restoreProperty(id, actor, req) {
  const existing = await Property.findOne({ _id: id, deletedAt: { $ne: null } });
  if (!existing) throw new NotFoundError('Archived property not found.');

  existing.deletedAt = null;
  existing.deletedBy = null;
  existing.deletionReason = null;
  existing.updatedBy = actor.id;
  await existing.save();

  await recordAuditEvent({
    actor,
    action: AUDIT_ACTIONS.RESTORE,
    resourceType: 'PROPERTY',
    resourceId: existing._id,
    resourceNumber: existing.propertyNumber,
    description: `Restored property ${existing.propertyNumber}`,
    req,
  });

  return serializeProperty(existing);
}

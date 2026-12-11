import mongoose from 'mongoose';
import { LoanProposal, Property } from '../models/index.js';
import {
  normalizeName,
  phoneticNormalizeIndianName,
  normalizeMobile,
  normalizeSurveyNumber,
  escapeRegex,
  stringSimilarity,
} from '../utils/normalize.js';
import { computePanBlindIndex, normalizePAN } from '../security/encryption/fieldCrypto.js';
import { hasPermission, buildRecordScopeFilter } from '../security/permissions/rbac.js';
import { AUDIT_ACTIONS, PERMISSIONS } from '../constants/index.js';
import { serializeProperty } from './property.service.js';
import { serializeProposal } from './proposal.service.js';
import { recordAuditEvent } from './audit.service.js';

function scoreCandidate(queryNorm, queryPhonetic, fields = []) {
  let best = 0;
  for (const raw of fields) {
    if (!raw) continue;
    const val = normalizeName(raw);
    if (val === queryNorm) return 1.0;
    if (val.includes(queryNorm)) best = Math.max(best, 0.9);
    const valPhon = phoneticNormalizeIndianName(raw);
    if (valPhon === queryPhonetic) best = Math.max(best, 0.88);
    if (valPhon.includes(queryPhonetic)) best = Math.max(best, 0.8);
    best = Math.max(best, stringSimilarity(queryPhonetic, valPhon) * 0.78);
  }
  return best;
}

export async function globalSmartSearch(
  {
    query = '',
    type = 'ALL', // 'ALL' | 'PROPOSALS' | 'PROPERTIES'
    stateId,
    districtId,
    mandalId,
    villageId,
    limit = 20,
  },
  actor,
  req
) {
  const canReadProposals = hasPermission(actor.permissions, PERMISSIONS.PROPOSALS_READ);
  const canReadProperties = hasPermission(actor.permissions, PERMISSIONS.PROPERTIES_READ);
  const canSearchPan = hasPermission(actor.permissions, PERMISSIONS.KYC_SEARCH_PAN);

  const scopeFilter = buildRecordScopeFilter(actor);
  const trimmed = String(query || '').trim();
  const queryNorm = normalizeName(trimmed);
  const queryPhonetic = phoneticNormalizeIndianName(trimmed);
  const normMobile = normalizeMobile(trimmed);
  const normSurvey = normalizeSurveyNumber(trimmed);
  const looksLikePan = /^[A-Za-z]{5}[0-9]{4}[A-Za-z]$/.test(trimmed);

  const boundedLimit = Math.min(50, Math.max(1, Number(limit) || 20));
  let proposals = [];
  let properties = [];

  if (canReadProposals && (type === 'ALL' || type === 'PROPOSALS')) {
    const filter = { deletedAt: null, ...scopeFilter };
    const orClauses = [];

    if (trimmed) {
      const safe = escapeRegex(trimmed);
      orClauses.push(
        { proposalNumber: { $regex: safe, $options: 'i' } },
        { borrowerSearchName: { $regex: escapeRegex(queryNorm), $options: 'i' } },
        { referenceSearchName: { $regex: escapeRegex(queryNorm), $options: 'i' } }
      );
      if (queryPhonetic) {
        orClauses.push({ borrowerPhoneticName: { $regex: escapeRegex(queryPhonetic), $options: 'i' } });
      }
      if (normMobile.length >= 4) {
        orClauses.push({ borrowerSearchMobile: { $regex: escapeRegex(normMobile) } });
      }
      if (looksLikePan && canSearchPan) {
        orClauses.push({ 'kycRecords.panBlindIndex': computePanBlindIndex(normalizePAN(trimmed)) });
      }
    }

    if (orClauses.length > 0) {
      filter.$or = orClauses;
    }

    // Bounded candidate retrieval (never loading entire DB into Node.js)
    const rawProps = await LoanProposal.find(filter)
      .sort({ updatedAt: -1 })
      .limit(60)
      .populate('borrowerPartyId', 'name mobile email')
      .populate('referencePartyId', 'name mobile')
      .lean();

    proposals = rawProps
      .map((p) => {
        let score = 0.5;
        if (trimmed) {
          score = Math.max(
            p.proposalNumber?.toLowerCase() === queryNorm ? 1.0 : 0,
            scoreCandidate(queryNorm, queryPhonetic, [
              p.proposalNumber,
              p.borrowerPartyId?.name,
              p.referencePartyId?.name,
              p.borrowerSearchMobile,
            ])
          );
          if (looksLikePan && canSearchPan) score = Math.max(score, 0.99);
        }
        return { item: serializeProposal(p), score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, boundedLimit)
      .map((x) => x.item);
  }

  if (canReadProperties && (type === 'ALL' || type === 'PROPERTIES')) {
    const filter = { deletedAt: null, ...scopeFilter };
    if (stateId) filter['parcels.stateId'] = new mongoose.Types.ObjectId(stateId);
    if (districtId) filter['parcels.districtId'] = new mongoose.Types.ObjectId(districtId);
    if (mandalId) filter['parcels.mandalId'] = new mongoose.Types.ObjectId(mandalId);
    if (villageId) filter['parcels.villageId'] = new mongoose.Types.ObjectId(villageId);

    const orClauses = [];
    if (trimmed) {
      const safe = escapeRegex(trimmed);
      orClauses.push(
        { propertyNumber: { $regex: safe, $options: 'i' } },
        { description: { $regex: safe, $options: 'i' } },
        { landmark: { $regex: safe, $options: 'i' } },
        { ownerSearchNames: { $regex: escapeRegex(queryNorm), $options: 'i' } },
        { referenceSearchName: { $regex: escapeRegex(queryNorm), $options: 'i' } },
        { 'parcels.villageName': { $regex: safe, $options: 'i' } },
        { 'parcels.mandalName': { $regex: safe, $options: 'i' } },
        { 'parcels.districtName': { $regex: safe, $options: 'i' } },
        { 'parcels.stateName': { $regex: safe, $options: 'i' } }
      );
      if (queryPhonetic) {
        orClauses.push({ ownerSearchNames: { $regex: escapeRegex(queryPhonetic), $options: 'i' } });
      }
      if (normMobile.length >= 4) {
        orClauses.push({ ownerSearchMobiles: { $regex: escapeRegex(normMobile) } });
      }
      if (normSurvey) {
        orClauses.push({ 'parcels.normalizedSurveyNumber': { $regex: escapeRegex(normSurvey), $options: 'i' } });
      }
    }

    if (orClauses.length > 0) {
      filter.$or = orClauses;
    }

    const rawProperties = await Property.find(filter)
      .sort({ updatedAt: -1 })
      .limit(60)
      .populate('owners.partyId', 'name mobile email')
      .populate('referencePartyId', 'name mobile')
      .lean();

    properties = rawProperties
      .map((prop) => {
        let score = 0.5;
        if (trimmed) {
          const ownerNames = (prop.owners || []).map((o) => o.partyId?.name).filter(Boolean);
          const parcelStrings = (prop.parcels || []).flatMap((pa) => [
            pa.surveyNumber,
            pa.villageName,
            pa.mandalName,
            pa.districtName,
            pa.stateName,
          ]);
          score = Math.max(
            prop.propertyNumber?.toLowerCase() === queryNorm ? 1.0 : 0,
            scoreCandidate(queryNorm, queryPhonetic, [
              prop.propertyNumber,
              prop.description,
              prop.landmark,
              ...ownerNames,
              ...parcelStrings,
              ...(prop.ownerSearchMobiles || []),
            ])
          );
        }
        // Location-aware boost when geographic filters match
        if (villageId && (prop.parcels || []).some((p) => String(p.villageId) === String(villageId))) {
          score += 0.1;
        }
        return { item: serializeProperty(prop), score };
      })
      .sort((a, b) => b.score - a.score)
      .slice(0, boundedLimit)
      .map((x) => x.item);
  }

  // Audit search access metadata without logging raw sensitive PAN/mobile strings
  await recordAuditEvent({
    actor,
    action: AUDIT_ACTIONS.SEARCH,
    resourceType: 'GLOBAL_SEARCH',
    description: `Executed global search (type=${type}, proposals=${proposals.length}, properties=${properties.length}, redactedQuery=${looksLikePan ? '[PAN_REDACTED]' : Boolean(trimmed)})`,
    req,
  }).catch(() => {});

  return {
    proposals,
    properties,
    counts: {
      proposals: proposals.length,
      properties: properties.length,
      total: proposals.length + properties.length,
    },
  };
}

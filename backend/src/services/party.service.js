import { Party } from '../models/index.js';
import { normalizeName, phoneticNormalizeIndianName, normalizeMobile, escapeRegex } from '../utils/normalize.js';
import { validateIndianMobile } from '../utils/indianValidators.js';
import { PARTY_TYPES } from '../constants/index.js';
import { NotFoundError, ValidationError } from '../utils/errors.js';

export function buildAddressText(addr = {}) {
  if (typeof addr === 'string') return addr.trim();
  const parts = [
    addr.line1,
    addr.line2,
    addr.villageOrCity,
    addr.district,
    addr.state,
    addr.postalCode,
    addr.country,
  ]
    .map((p) => (p ? String(p).trim() : ''))
    .filter(Boolean);
  return parts.join(', ');
}

export async function upsertOrCreateParty(
  input,
  actorId,
  session = null,
  { strictMobile = true } = {}
) {
  if (!input) return null;

  // If explicit partyId is selected by user, return existing without silently overwriting shared records
  if (input.partyId && !input.updateParty) {
    const existing = await Party.findById(input.partyId).session(session || null);
    if (existing) return existing;
  }

  const name = String(input.name || '').trim();
  if (!name) return null;

  const addrObj = typeof input.address === 'object' && input.address !== null
    ? {
        line1: input.address.line1 || '',
        line2: input.address.line2 || '',
        villageOrCity: input.address.villageOrCity || '',
        district: input.address.district || '',
        state: input.address.state || '',
        postalCode: input.address.postalCode || '',
        country: input.address.country || 'India',
      }
    : { line1: String(input.address || '').trim(), country: 'India' };

  const fullAddressText = input.fullAddressText?.trim() || buildAddressText(addrObj);
  const rawMobile = String(input.mobile || '').trim();
  let mobile = rawMobile;
  if (rawMobile) {
    const mobileCheck = validateIndianMobile(rawMobile);
    if (!mobileCheck.valid && strictMobile) {
      throw new ValidationError(mobileCheck.message);
    }
    if (mobileCheck.valid && mobileCheck.normalized) {
      mobile = mobileCheck.normalized;
    }
  }

  const payload = {
    partyType: input.partyType || PARTY_TYPES.INDIVIDUAL,
    name,
    normalizedName: normalizeName(name),
    phoneticName: phoneticNormalizeIndianName(name),
    mobile,
    normalizedMobile: normalizeMobile(mobile),
    email: String(input.email || '').trim().toLowerCase(),
    address: addrObj,
    fullAddressText,
    notes: String(input.notes || '').trim(),
    updatedBy: actorId,
  };

  if (input.partyId && input.updateParty) {
    const updated = await Party.findByIdAndUpdate(
      input.partyId,
      { $set: payload },
      { new: true, session: session || undefined }
    );
    if (updated) return updated;
  }

  payload.createdBy = actorId;
  if (session) {
    const [created] = await Party.create([payload], { session });
    return created;
  }
  return Party.create(payload);
}

export async function listParties({ search = '', page = 1, limit = 20 }) {
  const filter = { deletedAt: null };
  if (search) {
    const safe = escapeRegex(search.trim());
    const normMobile = normalizeMobile(search);
    filter.$or = [
      { normalizedName: { $regex: safe, $options: 'i' } },
      { phoneticName: { $regex: escapeRegex(phoneticNormalizeIndianName(search)), $options: 'i' } },
      ...(normMobile ? [{ normalizedMobile: { $regex: escapeRegex(normMobile) } }] : []),
    ];
  }
  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Party.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(limit).lean(),
    Party.countDocuments(filter),
  ]);
  return { items, total, page, limit };
}

export async function getPartyById(id) {
  const party = await Party.findOne({ _id: id, deletedAt: null }).lean();
  if (!party) throw new NotFoundError('Party record not found.');
  return party;
}

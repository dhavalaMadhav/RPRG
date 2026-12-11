import { MasterData, Location, Role, ReportTemplate } from '../models/index.js';
import {
  DEFAULT_ROLE_PERMISSIONS,
  LOCATION_LEVELS,
  MASTER_CATEGORIES,
  ROLES,
} from '../constants/index.js';
import { normalizeName } from '../utils/normalize.js';
import { recordAuditEvent } from './audit.service.js';
import { ConflictError, NotFoundError, BadRequestError } from '../utils/errors.js';

export async function listMasterData({ category, includeInactive = false, search = '' } = {}) {
  const filter = {};
  if (category) filter.category = category;
  if (!includeInactive) filter.isActive = true;
  if (search) {
    const safe = String(search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { label: { $regex: safe, $options: 'i' } },
      { code: { $regex: safe, $options: 'i' } },
    ];
  }
  return MasterData.find(filter).sort({ category: 1, sortOrder: 1, label: 1 }).lean();
}

export async function createMasterItem({ category, code, label, description = '', sortOrder = 0, parentId = null }, actor, req) {
  const cleanCode = String(code).trim().toUpperCase();
  const existing = await MasterData.findOne({ category, code: cleanCode });
  if (existing) {
    throw new ConflictError(`Master code ${cleanCode} already exists in ${category}.`);
  }
  const doc = await MasterData.create({
    category,
    code: cleanCode,
    label: String(label).trim(),
    description,
    sortOrder,
    parentId: parentId || null,
    isActive: true,
    createdBy: actor.id,
    updatedBy: actor.id,
  });

  await recordAuditEvent({
    actor,
    action: 'MASTER_DATA_CHANGE',
    resourceType: 'MASTER_DATA',
    resourceId: doc._id,
    description: `Created master item ${category}:${cleanCode} (${doc.label})`,
    req,
  });
  return doc;
}

export async function updateMasterItem(id, updates, actor, req) {
  const doc = await MasterData.findById(id);
  if (!doc) throw new NotFoundError('Master data item not found.');

  if (updates.label !== undefined) doc.label = String(updates.label).trim();
  if (updates.description !== undefined) doc.description = String(updates.description).trim();
  if (updates.sortOrder !== undefined) doc.sortOrder = Number(updates.sortOrder);
  if (updates.isActive !== undefined) doc.isActive = Boolean(updates.isActive);
  doc.updatedBy = actor.id;
  await doc.save();

  await recordAuditEvent({
    actor,
    action: 'MASTER_DATA_CHANGE',
    resourceType: 'MASTER_DATA',
    resourceId: doc._id,
    description: `Updated master item ${doc.category}:${doc.code}`,
    changes: updates,
    req,
  });
  return doc;
}

export async function listLocations({ level, parentId, includeInactive = false } = {}) {
  const filter = {};
  if (level) filter.level = level;
  if (parentId !== undefined) filter.parentId = parentId || null;
  if (!includeInactive) filter.isActive = true;
  return Location.find(filter).sort({ sortOrder: 1, name: 1 }).lean();
}

export async function createLocation({ level, name, code = '', parentId = null, sortOrder = 0 }, actor, req) {
  const normalizedName = normalizeName(name);
  let stateId = null;
  let districtId = null;
  let mandalId = null;

  if (level !== LOCATION_LEVELS.STATE) {
    if (!parentId) {
      throw new BadRequestError(`Parent location is required for ${level}.`);
    }
    const parent = await Location.findById(parentId);
    if (!parent) throw new NotFoundError('Parent location not found.');

    if (level === LOCATION_LEVELS.DISTRICT) {
      if (parent.level !== LOCATION_LEVELS.STATE) throw new BadRequestError('District parent must be a State.');
      stateId = parent._id;
    } else if (level === LOCATION_LEVELS.MANDAL) {
      if (parent.level !== LOCATION_LEVELS.DISTRICT) throw new BadRequestError('Mandal parent must be a District.');
      stateId = parent.stateId;
      districtId = parent._id;
    } else if (level === LOCATION_LEVELS.VILLAGE) {
      if (parent.level !== LOCATION_LEVELS.MANDAL) throw new BadRequestError('Village parent must be a Mandal/Taluq.');
      stateId = parent.stateId;
      districtId = parent.districtId;
      mandalId = parent._id;
    }
  }

  const doc = await Location.create({
    level,
    name: String(name).trim(),
    normalizedName,
    code,
    parentId: parentId || null,
    stateId,
    districtId,
    mandalId,
    sortOrder,
    isActive: true,
    createdBy: actor.id,
    updatedBy: actor.id,
  });

  await recordAuditEvent({
    actor,
    action: 'MASTER_DATA_CHANGE',
    resourceType: 'LOCATION',
    resourceId: doc._id,
    description: `Created location ${level}: ${doc.name}`,
    req,
  });
  return doc;
}

export async function updateLocation(id, updates, actor, req) {
  const doc = await Location.findById(id);
  if (!doc) throw new NotFoundError('Location not found.');
  if (updates.name !== undefined) {
    doc.name = String(updates.name).trim();
    doc.normalizedName = normalizeName(doc.name);
  }
  if (updates.code !== undefined) doc.code = String(updates.code).trim();
  if (updates.sortOrder !== undefined) doc.sortOrder = Number(updates.sortOrder);
  if (updates.isActive !== undefined) doc.isActive = Boolean(updates.isActive);
  doc.updatedBy = actor.id;
  await doc.save();

  await recordAuditEvent({
    actor,
    action: 'MASTER_DATA_CHANGE',
    resourceType: 'LOCATION',
    resourceId: doc._id,
    description: `Updated location ${doc.level}: ${doc.name}`,
    changes: updates,
    req,
  });
  return doc;
}

/**
 * Idempotently initializes system roles, provisional report templates,
 * configurable master data defaults, and sample Telangana locations if empty.
 */
export async function ensureSystemDefaults() {
  const roleDefs = [
    {
      name: ROLES.SUPER_ADMIN,
      displayName: 'Super Administrator',
      description: 'Full operational and administrative control with audited access.',
      permissions: DEFAULT_ROLE_PERMISSIONS[ROLES.SUPER_ADMIN],
    },
    {
      name: ROLES.EDITOR,
      displayName: 'Legal / Finance Editor',
      description: 'Create and update loan proposals, properties, media, and reports.',
      permissions: DEFAULT_ROLE_PERMISSIONS[ROLES.EDITOR],
    },
    {
      name: ROLES.VIEWER,
      displayName: 'Read-Only Viewer',
      description: 'View authorized records, search, and preview reports without modification.',
      permissions: DEFAULT_ROLE_PERMISSIONS[ROLES.VIEWER],
    },
  ];

  for (const r of roleDefs) {
    await Role.updateOne({ name: r.name }, { $setOnInsert: r }, { upsert: true });
  }

  const templateDefs = [
    {
      code: 'PROV_PROPERTY_FORM',
      officialCode: 'RPT-01 (Provisional Mapping)',
      isProvisional: true,
      name: 'Original Property Detail Form',
      description: 'Faithful landscape reproduction of the RPRG Property Detail one-page form with continuation support.',
      targetResourceType: 'PROPERTY',
      orientation: 'landscape',
      supportedFormats: ['PDF', 'DOCX'],
      supportedLanguages: ['en', 'te', 'hi'],
    },
    {
      code: 'PROV_LOAN_PROPOSAL_FORM',
      officialCode: 'RPT-02 (Provisional Mapping)',
      isProvisional: true,
      name: 'Provisional Loan Proposal Form (2-Page Structure)',
      description: 'Preserves Page 1 and Page 2 structure from the RPRG Loan Proposal Form guide.',
      targetResourceType: 'PROPOSAL',
      orientation: 'landscape',
      supportedFormats: ['PDF', 'DOCX'],
      supportedLanguages: ['en', 'te', 'hi'],
    },
    {
      code: 'PROV_PROPOSAL_SUMMARY',
      officialCode: 'RPT-03 (Provisional Mapping)',
      isProvisional: true,
      name: 'Loan Proposal Summary Report',
      description: 'Executive summary of borrower, KYC/ITR/GST availability, loans, and linked properties.',
      targetResourceType: 'PROPOSAL',
      orientation: 'portrait',
      supportedFormats: ['PDF', 'DOCX'],
      supportedLanguages: ['en', 'te', 'hi'],
    },
    {
      code: 'PROV_LINKED_PROPERTY_SUMMARY',
      officialCode: 'RPT-04 (Provisional Mapping)',
      isProvisional: true,
      name: 'Linked Property & Valuation Summary',
      description: 'Consolidated summary of properties linked to a loan proposal with valuation comparison.',
      targetResourceType: 'PROPOSAL',
      orientation: 'portrait',
      supportedFormats: ['PDF', 'DOCX'],
      supportedLanguages: ['en', 'te', 'hi'],
    },
    {
      code: 'PROV_DOCUMENT_CHECKLIST',
      officialCode: 'RPT-08 (Provisional Mapping)',
      isProvisional: true,
      name: 'Document Checklist & Pending Items Report',
      description: 'Four-state document availability breakdown across KYC, ITR, GST, and supporting files.',
      targetResourceType: 'BOTH',
      orientation: 'portrait',
      supportedFormats: ['PDF', 'DOCX'],
      supportedLanguages: ['en', 'te', 'hi'],
    },
  ];

  for (const t of templateDefs) {
    await ReportTemplate.updateOne({ code: t.code }, { $setOnInsert: t }, { upsert: true });
  }

  const masterDefaults = [
    // Proposal Statuses (provisional internal statuses)
    { category: MASTER_CATEGORIES.PROPOSAL_STATUS, code: 'DRAFT', label: 'Draft', sortOrder: 1 },
    { category: MASTER_CATEGORIES.PROPOSAL_STATUS, code: 'INFO_COLLECTION', label: 'Information Collection', sortOrder: 2 },
    { category: MASTER_CATEGORIES.PROPOSAL_STATUS, code: 'DOCS_PENDING', label: 'Documents Pending', sortOrder: 3 },
    { category: MASTER_CATEGORIES.PROPOSAL_STATUS, code: 'INFO_COMPLETE', label: 'Information Complete', sortOrder: 4 },
    { category: MASTER_CATEGORIES.PROPOSAL_STATUS, code: 'CLOSED', label: 'Closed', sortOrder: 5 },

    // Borrower Types
    { category: MASTER_CATEGORIES.BORROWER_TYPE, code: 'INDIVIDUAL', label: 'Individual', sortOrder: 1 },
    { category: MASTER_CATEGORIES.BORROWER_TYPE, code: 'PROPRIETORSHIP', label: 'Proprietorship', sortOrder: 2 },
    { category: MASTER_CATEGORIES.BORROWER_TYPE, code: 'PARTNERSHIP', label: 'Partnership Firm', sortOrder: 3 },
    { category: MASTER_CATEGORIES.BORROWER_TYPE, code: 'LLP', label: 'LLP', sortOrder: 4 },
    { category: MASTER_CATEGORIES.BORROWER_TYPE, code: 'COMPANY', label: 'Company', sortOrder: 5 },
    { category: MASTER_CATEGORIES.BORROWER_TYPE, code: 'OTHER', label: 'Other', sortOrder: 6 },

    // Loan Types
    { category: MASTER_CATEGORIES.LOAN_TYPE, code: 'BUSINESS_FUNDING', label: 'Business Funding', sortOrder: 1 },
    { category: MASTER_CATEGORIES.LOAN_TYPE, code: 'PROJECT_FUNDING', label: 'Project Funding', sortOrder: 2 },
    { category: MASTER_CATEGORIES.LOAN_TYPE, code: 'WORKING_CAPITAL', label: 'Working Capital', sortOrder: 3 },
    { category: MASTER_CATEGORIES.LOAN_TYPE, code: 'TERM_LOAN', label: 'Term Loan', sortOrder: 4 },
    { category: MASTER_CATEGORIES.LOAN_TYPE, code: 'LOAN_AGAINST_PROPERTY', label: 'Loan Against Property', sortOrder: 5 },
    { category: MASTER_CATEGORIES.LOAN_TYPE, code: 'OTHER', label: 'Other', sortOrder: 6 },

    // Property Types
    { category: MASTER_CATEGORIES.PROPERTY_TYPE, code: 'AGRICULTURAL_LAND', label: 'Agricultural Land', sortOrder: 1 },
    { category: MASTER_CATEGORIES.PROPERTY_TYPE, code: 'OPEN_PLOT', label: 'Open Plot', sortOrder: 2 },
    { category: MASTER_CATEGORIES.PROPERTY_TYPE, code: 'RESIDENTIAL_BUILDING', label: 'Residential Building / House', sortOrder: 3 },
    { category: MASTER_CATEGORIES.PROPERTY_TYPE, code: 'COMMERCIAL_PROPERTY', label: 'Commercial Property', sortOrder: 4 },
    { category: MASTER_CATEGORIES.PROPERTY_TYPE, code: 'INDUSTRIAL_SITE', label: 'Industrial Site', sortOrder: 5 },

    // Land Use Categories
    { category: MASTER_CATEGORIES.LAND_USE, code: 'AGRICULTURAL', label: 'Agricultural', sortOrder: 1 },
    { category: MASTER_CATEGORIES.LAND_USE, code: 'RESIDENTIAL', label: 'Residential', sortOrder: 2 },
    { category: MASTER_CATEGORIES.LAND_USE, code: 'COMMERCIAL', label: 'Commercial', sortOrder: 3 },
    { category: MASTER_CATEGORIES.LAND_USE, code: 'INDUSTRIAL', label: 'Industrial', sortOrder: 4 },
    { category: MASTER_CATEGORIES.LAND_USE, code: 'MIXED_USE', label: 'Mixed Use / Conservation', sortOrder: 5 },
    { category: MASTER_CATEGORIES.LAND_USE, code: 'OTHER', label: 'Other', sortOrder: 6 },

    // Banks
    { category: MASTER_CATEGORIES.BANK, code: 'SBI', label: 'State Bank of India (SBI)', sortOrder: 1 },
    { category: MASTER_CATEGORIES.BANK, code: 'HDFC', label: 'HDFC Bank', sortOrder: 2 },
    { category: MASTER_CATEGORIES.BANK, code: 'ICICI', label: 'ICICI Bank', sortOrder: 3 },
    { category: MASTER_CATEGORIES.BANK, code: 'AXIS', label: 'Axis Bank', sortOrder: 4 },
    { category: MASTER_CATEGORIES.BANK, code: 'UNION', label: 'Union Bank of India', sortOrder: 5 },
    { category: MASTER_CATEGORIES.BANK, code: 'CANARA', label: 'Canara Bank', sortOrder: 6 },
    { category: MASTER_CATEGORIES.BANK, code: 'KOTAK', label: 'Kotak Mahindra Bank', sortOrder: 7 },
    { category: MASTER_CATEGORIES.BANK, code: 'OTHER', label: 'Other Bank / NBFC', sortOrder: 8 },

    // Document Categories
    { category: MASTER_CATEGORIES.DOCUMENT_CATEGORY, code: 'APPLICANT_ID', label: 'Applicant Identification', sortOrder: 1 },
    { category: MASTER_CATEGORIES.DOCUMENT_CATEGORY, code: 'PAN_CARD', label: 'PAN Card Copy', sortOrder: 2 },
    { category: MASTER_CATEGORIES.DOCUMENT_CATEGORY, code: 'AADHAAR_DOC', label: 'Aadhaar (Masked / Authorized)', sortOrder: 3 },
    { category: MASTER_CATEGORIES.DOCUMENT_CATEGORY, code: 'ITR_DOCS', label: 'ITR Documents', sortOrder: 4 },
    { category: MASTER_CATEGORIES.DOCUMENT_CATEGORY, code: 'GST_DOCS', label: 'GST Registration & Returns', sortOrder: 5 },
    { category: MASTER_CATEGORIES.DOCUMENT_CATEGORY, code: 'PROPERTY_DOCS', label: 'Property Title / EC / ROR Documents', sortOrder: 6 },
    { category: MASTER_CATEGORIES.DOCUMENT_CATEGORY, code: 'EXISTING_LOAN_DOCS', label: 'Existing Loan Statements', sortOrder: 7 },
    { category: MASTER_CATEGORIES.DOCUMENT_CATEGORY, code: 'OTHER_DOCS', label: 'Other Supporting Information', sortOrder: 8 },
  ];

  for (const m of masterDefaults) {
    await MasterData.updateOne(
      { category: m.category, code: m.code },
      { $setOnInsert: { ...m, isActive: true } },
      { upsert: true }
    );
  }

  // Ensure a small clearly-labeled Telangana development geography starter exists if locations is empty
  const locCount = await Location.countDocuments();
  if (locCount === 0) {
    const tg = await Location.create({
      level: LOCATION_LEVELS.STATE,
      name: 'Telangana',
      normalizedName: 'telangana',
      code: 'TG',
      isSampleDataset: true,
      sortOrder: 1,
    });
    const ap = await Location.create({
      level: LOCATION_LEVELS.STATE,
      name: 'Andhra Pradesh',
      normalizedName: 'andhra pradesh',
      code: 'AP',
      isSampleDataset: true,
      sortOrder: 2,
    });

    const districts = [
      {
        name: 'Rangareddy',
        mandals: [
          { name: 'Rajendranagar', villages: ['Attapur', 'Bandlaguda Jagir', 'Kismatpur', 'Narsingi'] },
          { name: 'Shankarpally', villages: ['Mokila', 'Kondakal', 'Proddutur', 'Shankarpally'] },
          { name: 'Maheshwaram', villages: ['Tukkuguda', 'Mankhal', 'Sardar Nagar'] },
        ],
      },
      {
        name: 'Hyderabad',
        mandals: [
          { name: 'Khairatabad', villages: ['Banjara Hills', 'Jubilee Hills', 'Somajiguda'] },
          { name: 'Shaikpet', villages: ['Madhapur', 'Gachibowli', 'Raidurg'] },
        ],
      },
      {
        name: 'Medchal-Malkajgiri',
        mandals: [
          { name: 'Medchal', villages: ['Gundlapochampally', 'Kandlakoya', 'Medchal'] },
          { name: 'Quthbullapur', villages: ['Kompally', 'Bachupally', 'Nizampet'] },
        ],
      },
      {
        name: 'Sangareddy',
        mandals: [
          { name: 'Patancheru', villages: ['Tellapur', 'Kollur', 'Isnapur'] },
          { name: 'Ameenpur', villages: ['Ameenpur', 'Beeramguda'] },
        ],
      },
    ];

    for (const d of districts) {
      const distDoc = await Location.create({
        level: LOCATION_LEVELS.DISTRICT,
        name: d.name,
        normalizedName: normalizeName(d.name),
        parentId: tg._id,
        stateId: tg._id,
        isSampleDataset: true,
      });
      for (const m of d.mandals) {
        const mandalDoc = await Location.create({
          level: LOCATION_LEVELS.MANDAL,
          name: m.name,
          normalizedName: normalizeName(m.name),
          parentId: distDoc._id,
          stateId: tg._id,
          districtId: distDoc._id,
          isSampleDataset: true,
        });
        for (const v of m.villages) {
          await Location.create({
            level: LOCATION_LEVELS.VILLAGE,
            name: v,
            normalizedName: normalizeName(v),
            parentId: mandalDoc._id,
            stateId: tg._id,
            districtId: distDoc._id,
            mandalId: mandalDoc._id,
            isSampleDataset: true,
          });
        }
      }
    }

    // Minimal AP district sample
    const vja = await Location.create({
      level: LOCATION_LEVELS.DISTRICT,
      name: 'NTR (Vijayawada)',
      normalizedName: 'ntr (vijayawada)',
      parentId: ap._id,
      stateId: ap._id,
      isSampleDataset: true,
    });
    const vjaM = await Location.create({
      level: LOCATION_LEVELS.MANDAL,
      name: 'Vijayawada Urban',
      normalizedName: 'vijayawada urban',
      parentId: vja._id,
      stateId: ap._id,
      districtId: vja._id,
      isSampleDataset: true,
    });
    await Location.create({
      level: LOCATION_LEVELS.VILLAGE,
      name: 'Benz Circle',
      normalizedName: 'benz circle',
      parentId: vjaM._id,
      stateId: ap._id,
      districtId: vja._id,
      mandalId: vjaM._id,
      isSampleDataset: true,
    });
  }
}

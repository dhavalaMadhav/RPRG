import { z } from 'zod';
import {
  APPLICABILITY_VALUES,
  EXTENT_UNIT_VALUES,
  INFORMATION_STATUS_VALUES,
  LOCATION_LEVELS,
  MASTER_CATEGORIES,
  PARTY_ROLE_VALUES,
  PARTY_TYPES,
  ROLES,
  TRANSACTION_TYPE_VALUES,
  VALUATION_BASIS,
  YEAR_CLASSIFICATION,
} from '../constants/index.js';

export const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid identifier format.');

export const idParamSchema = z.object({
  id: objectIdSchema,
});

export const decimalStringSchema = z
  .union([z.string(), z.number(), z.null()])
  .optional()
  .transform((val) => {
    if (val === undefined || val === null || val === '') return null;
    const s = String(val).trim();
    if (!/^-?\d+(\.\d{1,4})?$/.test(s)) {
      throw new Error('Must be a valid decimal number.');
    }
    return s;
  });

export const partyInputSchema = z.object({
  partyId: objectIdSchema.optional().nullable(),
  updateParty: z.boolean().optional(),
  partyType: z.enum(Object.values(PARTY_TYPES)).optional().default('INDIVIDUAL'),
  role: z.enum(PARTY_ROLE_VALUES).optional(),
  name: z.string().trim().max(200).optional().default(''),
  mobile: z.string().trim().max(24).optional().default(''),
  email: z.string().trim().max(200).optional().default(''),
  address: z
    .union([
      z.string().trim().max(500),
      z.object({
        line1: z.string().trim().max(200).optional().default(''),
        line2: z.string().trim().max(200).optional().default(''),
        villageOrCity: z.string().trim().max(120).optional().default(''),
        district: z.string().trim().max(120).optional().default(''),
        state: z.string().trim().max(120).optional().default(''),
        postalCode: z.string().trim().max(20).optional().default(''),
        country: z.string().trim().max(80).optional().default('India'),
      }),
    ])
    .optional(),
  fullAddressText: z.string().trim().max(500).optional().default(''),
  notes: z.string().trim().max(1000).optional().default(''),
  ownershipShare: z.string().trim().max(60).optional().default(''),
});

const valuationEntryInputSchema = z
  .object({
    amount: decimalStringSchema,
    basis: z.enum(Object.values(VALUATION_BASIS)).optional().default('NOT_CONFIRMED'),
    unit: z.enum([...EXTENT_UNIT_VALUES, '']).optional().default(''),
    valuationDate: z.string().optional().nullable(),
    sourceRemarks: z.string().trim().max(500).optional().default(''),
  })
  .optional();

export const propertyBodySchema = z.object({
  propertyDate: z.string().optional(),
  description: z.string().trim().max(500).optional().default(''),
  propertyTypeId: objectIdSchema.optional().nullable(),
  propertyTypeLabel: z.string().trim().max(160).optional().default(''),
  owners: z.array(partyInputSchema).max(25).optional().default([]),
  reference: partyInputSchema.optional().nullable(),
  parcels: z
    .array(
      z.object({
        propertyDetails: z.string().trim().max(400).optional().default(''),
        extent: decimalStringSchema,
        extentUnit: z.enum(EXTENT_UNIT_VALUES).optional().default('ACRES'),
        surveyNumber: z.string().trim().max(80).optional().default(''),
        stateId: objectIdSchema.optional().nullable(),
        stateName: z.string().trim().max(160).optional().default(''),
        districtId: objectIdSchema.optional().nullable(),
        districtName: z.string().trim().max(160).optional().default(''),
        mandalId: objectIdSchema.optional().nullable(),
        mandalName: z.string().trim().max(160).optional().default(''),
        villageId: objectIdSchema.optional().nullable(),
        villageName: z.string().trim().max(160).optional().default(''),
      })
    )
    .max(50)
    .optional()
    .default([]),
  titleDetails: z.string().trim().max(3000).optional().default(''),
  transactionType: z.enum([...TRANSACTION_TYPE_VALUES, '']).optional().default(''),
  transactionOtherDetails: z.string().trim().max(400).optional().default(''),
  landUseId: objectIdSchema.optional().nullable(),
  landUseLabel: z.string().trim().max(160).optional().default(''),
  landUseNotes: z.string().trim().max(500).optional().default(''),
  thirdPartyAgreements: z
    .object({
      status: z.enum(INFORMATION_STATUS_VALUES).optional().default('NOT_PROVIDED'),
      entries: z
        .array(
          z.object({
            agreementDescription: z.string().trim().max(1000).optional().default(''),
            otherPartyName: z.string().trim().max(200).optional().default(''),
            agreementDate: z.string().optional().nullable(),
            referenceNumber: z.string().trim().max(120).optional().default(''),
            remarks: z.string().trim().max(1000).optional().default(''),
            documentId: objectIdSchema.optional().nullable(),
          })
        )
        .max(25)
        .optional()
        .default([]),
    })
    .optional(),
  courtCases: z
    .object({
      status: z.enum(INFORMATION_STATUS_VALUES).optional().default('NOT_PROVIDED'),
      entries: z
        .array(
          z.object({
            caseNumber: z.string().trim().max(120).optional().default(''),
            courtName: z.string().trim().max(200).optional().default(''),
            caseDescription: z.string().trim().max(1000).optional().default(''),
            recordedCaseStatus: z.string().trim().max(160).optional().default(''),
            relevantDate: z.string().optional().nullable(),
            remarks: z.string().trim().max(1000).optional().default(''),
            documentId: objectIdSchema.optional().nullable(),
          })
        )
        .max(25)
        .optional()
        .default([]),
    })
    .optional(),
  valuations: z
    .object({
      ownerRate: valuationEntryInputSchema,
      cardValue: valuationEntryInputSchema,
      marketValue: valuationEntryInputSchema,
    })
    .optional(),
  otherIssuesStatus: z.enum(INFORMATION_STATUS_VALUES).optional().default('NOT_PROVIDED'),
  otherIssues: z.string().trim().max(3000).optional().default(''),
  generalNotes: z.string().trim().max(10000).optional().default(''),
  landmark: z.string().trim().max(500).optional().default(''),
  location: z
    .object({
      type: z.literal('Point').optional(),
      coordinates: z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]).optional(),
    })
    .optional()
    .nullable(),
  recordStatus: z.enum(['DRAFT', 'ACTIVE']).optional().default('ACTIVE'),
  duplicateOverrideReason: z.string().trim().max(500).optional().default(''),
  version: z.number().int().positive().optional(),
  changeSummary: z.string().trim().max(500).optional().default(''),
});

export const proposalBodySchema = z.object({
  proposalDate: z.string().optional(),
  borrower: partyInputSchema.optional().nullable(),
  reference: partyInputSchema.optional().nullable(),
  borrowerTypeId: objectIdSchema.optional().nullable(),
  borrowerTypeLabel: z.string().trim().max(160).optional().default(''),
  additionalParties: z.array(partyInputSchema).max(20).optional().default([]),
  kycRecords: z
    .array(
      z.object({
        _id: objectIdSchema.optional(),
        partyId: objectIdSchema.optional().nullable(),
        partyRole: z.enum(PARTY_ROLE_VALUES),
        partyLabel: z.string().trim().max(160).optional().default(''),
        panStatus: z.enum(INFORMATION_STATUS_VALUES).optional().default('NOT_PROVIDED'),
        panApplicability: z.enum(APPLICABILITY_VALUES).optional().default('APPLICABLE'),
        panNumber: z.string().trim().max(20).optional(),
        clearPan: z.boolean().optional(),
        panDocumentIds: z.array(objectIdSchema).optional(),
        panRemarks: z.string().trim().max(500).optional().default(''),
        aadhaarStatus: z.enum(INFORMATION_STATUS_VALUES).optional().default('NOT_PROVIDED'),
        aadhaarApplicability: z.enum(APPLICABILITY_VALUES).optional().default('NOT_CONFIRMED'),
        aadhaarNumber: z.string().trim().max(20).optional(),
        clearAadhaar: z.boolean().optional(),
        aadhaarDocumentIds: z.array(objectIdSchema).optional(),
        aadhaarRemarks: z.string().trim().max(500).optional().default(''),
      })
    )
    .max(25)
    .optional()
    .default([]),
  itrRecords: z
    .array(
      z.object({
        _id: objectIdSchema.optional(),
        partyId: objectIdSchema.optional().nullable(),
        partyRole: z.enum(PARTY_ROLE_VALUES),
        partyLabel: z.string().trim().max(160).optional().default(''),
        yearLabel: z.string().trim().min(2).max(20),
        yearClassification: z.enum(Object.values(YEAR_CLASSIFICATION)).optional().default('NOT_CONFIRMED'),
        status: z.enum(INFORMATION_STATUS_VALUES).optional().default('NOT_PROVIDED'),
        applicability: z.enum(APPLICABILITY_VALUES).optional().default('APPLICABLE'),
        documentIds: z.array(objectIdSchema).optional(),
        remarks: z.string().trim().max(500).optional().default(''),
      })
    )
    .max(80)
    .optional()
    .default([]),
  gstRecords: z
    .array(
      z.object({
        _id: objectIdSchema.optional(),
        applicability: z.enum(APPLICABILITY_VALUES).optional().default('NOT_CONFIRMED'),
        registrationStatus: z.enum(INFORMATION_STATUS_VALUES).optional().default('NOT_PROVIDED'),
        gstin: z.string().trim().max(20).optional().default(''),
        registeredBusinessName: z.string().trim().max(200).optional().default(''),
        documentIds: z.array(objectIdSchema).optional(),
        remarks: z.string().trim().max(500).optional().default(''),
      })
    )
    .max(10)
    .optional()
    .default([]),
  loanTypeId: objectIdSchema.optional().nullable(),
  loanTypeLabel: z.string().trim().max(160).optional().default(''),
  requestedLoanAmount: decimalStringSchema,
  bankId: objectIdSchema.optional().nullable(),
  bankName: z.string().trim().max(160).optional().default(''),
  existingLoans: z
    .array(
      z.object({
        _id: objectIdSchema.optional(),
        loanCategory: z.enum(['EXISTING_OBLIGATION', 'PROPOSED_FACILITY']).optional().default('EXISTING_OBLIGATION'),
        loanNature: z.string().trim().max(200).optional().default(''),
        loanAmount: decimalStringSchema,
        emi: decimalStringSchema,
        emiStatus: z.enum(['KNOWN', 'TO_BE_CONFIRMED_BY_LENDER', 'NOT_APPLICABLE']).optional(),
        bankId: objectIdSchema.optional().nullable(),
        bankName: z.string().trim().max(160).optional().default(''),
        remarks: z.string().trim().max(500).optional().default(''),
      })
    )
    .max(30)
    .optional()
    .default([]),
  promoterBorrowerDetails: z.string().trim().max(10000).optional().default(''),
  natureOfLoanNarrative: z.string().trim().max(10000).optional().default(''),
  notes: z.string().trim().max(5000).optional().default(''),
  documentChecklist: z
    .array(
      z.object({
        _id: objectIdSchema.optional(),
        categoryId: objectIdSchema.optional().nullable(),
        categoryLabel: z.string().trim().min(1).max(200),
        applicableTo: z.string().trim().max(160).optional().default(''),
        status: z.enum(INFORMATION_STATUS_VALUES).optional().default('NOT_PROVIDED'),
        applicability: z.enum(APPLICABILITY_VALUES).optional().default('APPLICABLE'),
        documentIds: z.array(objectIdSchema).optional(),
        dateReceived: z.string().optional().nullable(),
        remarks: z.string().trim().max(500).optional().default(''),
      })
    )
    .max(40)
    .optional()
    .default([]),
  propertyIds: z.array(objectIdSchema).max(25).optional(),
  statusId: objectIdSchema.optional().nullable(),
  status: z.string().trim().max(100).optional(),
  recordStatus: z.enum(['DRAFT', 'ACTIVE']).optional().default('ACTIVE'),
  version: z.number().int().positive().optional(),
  changeSummary: z.string().trim().max(500).optional().default(''),
});

export const createUserSchema = z.object({
  fullName: z.string().trim().min(2).max(160),
  email: z.string().trim().email().max(200),
  mobile: z.string().trim().max(24).optional().default(''),
  role: z.enum(Object.values(ROLES)),
  branchCode: z.string().trim().max(40).optional().default('HYD-HQ'),
  isActive: z.boolean().optional().default(true),
  temporaryPassword: z.string().optional().default(''),
});

export const updateUserSchema = z.object({
  fullName: z.string().trim().min(2).max(160).optional(),
  mobile: z.string().trim().max(24).optional(),
  role: z.enum(Object.values(ROLES)).optional(),
  dataScope: z.enum(['FIRM_WIDE', 'ASSIGNED']).optional(),
  branchCode: z.string().trim().max(40).optional(),
  isActive: z.boolean().optional(),
});

export const createLocationSchema = z.object({
  level: z.enum(Object.values(LOCATION_LEVELS)),
  name: z.string().trim().min(1).max(160),
  code: z.string().trim().max(40).optional().default(''),
  parentId: objectIdSchema.optional().nullable(),
  sortOrder: z.number().int().optional().default(0),
});

export const createMasterSchema = z.object({
  category: z.enum(Object.values(MASTER_CATEGORIES)).optional(),
  code: z.string().trim().min(1).max(64),
  label: z.string().trim().min(1).max(160),
  description: z.string().trim().max(400).optional().default(''),
  sortOrder: z.number().int().optional().default(0),
  parentId: objectIdSchema.optional().nullable(),
});

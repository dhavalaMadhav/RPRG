import { z } from 'zod';
import { EXTENT_UNIT_VALUES, INFORMATION_STATUS_VALUES } from '../../constants/index.js';

/**
 * Phase 2 Reusable Import Schema Interface.
 * Bulk Excel/CSV import is a Phase 2 enhancement (Pitch Deck p. 4) and is NOT enabled as a Phase 1 MVP UI workflow.
 * These schemas provide validated row contracts for future Phase 2 template download, mapping, and dry-run preview.
 */
export const propertyImportRowSchema = z.object({
  ownerName: z.string().min(1),
  ownerMobile: z.string().optional().default(''),
  ownerEmail: z.string().optional().default(''),
  ownerAddress: z.string().optional().default(''),
  propertyDetails: z.string().min(1),
  surveyNumber: z.string().min(1),
  extent: z.string().min(1),
  extentUnit: z.enum(EXTENT_UNIT_VALUES),
  stateName: z.string().min(1),
  districtName: z.string().min(1),
  mandalName: z.string().min(1),
  villageName: z.string().min(1),
  thirdPartyAgreementsStatus: z.enum(INFORMATION_STATUS_VALUES).default('NOT_PROVIDED'),
  courtCasesStatus: z.enum(INFORMATION_STATUS_VALUES).default('NOT_PROVIDED'),
  landmark: z.string().optional().default(''),
});

export const proposalImportRowSchema = z.object({
  borrowerName: z.string().min(1),
  borrowerMobile: z.string().optional().default(''),
  borrowerEmail: z.string().optional().default(''),
  borrowerAddress: z.string().optional().default(''),
  loanTypeLabel: z.string().optional().default(''),
  requestedLoanAmount: z.string().optional().default(''),
  bankName: z.string().optional().default(''),
  notes: z.string().optional().default(''),
});

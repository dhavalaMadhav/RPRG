import { describe, it, expect } from 'vitest';
import {
  normalizePan,
  validatePan,
  validateAadhaarLast4,
  validateGstin,
  validateIndianMobile,
  normalizeIndianMobile,
  computeGstinCheckDigit,
} from '../src/utils/indianValidators.js';

describe('Indian Identifier Validators', () => {
  it('validates and uppercases PAN numbers and checks holder category against entity role', () => {
    expect(normalizePan(' abcpd1234f ')).toBe('ABCPD1234F');

    const validInd = validatePan('abcpp1234f', 'APPLICANT');
    expect(validInd.valid).toBe(true);
    expect(validInd.severity).toBe('success');
    expect(validInd.message).toContain('Valid PAN format');

    const categoryMismatch = validatePan('AABCC1234F', 'APPLICANT');
    expect(categoryMismatch.valid).toBe(true);
    expect(categoryMismatch.categoryMatch).toBe(false);
    expect(categoryMismatch.severity).toBe('warning');

    const firmOk = validatePan('AABCF1234K', 'FIRM_COMPANY');
    expect(firmOk.valid).toBe(true);
    expect(firmOk.categoryMatch).toBe(true);
    expect(firmOk.severity).toBe('success');

    const badFormat = validatePan('INVALID123', 'APPLICANT');
    expect(badFormat.valid).toBe(false);
    expect(badFormat.formatValid).toBe(false);
    expect(badFormat.severity).toBe('error');
  });

  it('validates optional Aadhaar last 4 numeric digits only', () => {
    expect(validateAadhaarLast4('').valid).toBe(true);
    expect(validateAadhaarLast4('').isEmpty).toBe(true);

    const valid = validateAadhaarLast4('9012');
    expect(valid.valid).toBe(true);
    expect(valid.severity).toBe('success');

    expect(validateAadhaarLast4('123').valid).toBe(false);
    expect(validateAadhaarLast4('123456789012').valid).toBe(false);
    expect(validateAadhaarLast4('12a4').valid).toBe(false);
  });

  it('validates 15-char GSTIN structure, state code, Mod-36 checksum, and embedded PAN mismatch', () => {
    expect(computeGstinCheckDigit('36AABCT9999K1Z')).toBe('C');

    const validGst = validateGstin('36aabct9999k1zc', { businessPan: 'AABCT9999K' });
    expect(validGst.valid).toBe(true);
    expect(validGst.normalized).toBe('36AABCT9999K1ZC');
    expect(validGst.stateName).toBe('Telangana');
    expect(validGst.panMismatch).toBe(false);
    expect(validGst.severity).toBe('success');

    const mismatchGst = validateGstin('36AABCT9999K1ZC', { businessPan: 'AAACF1111B' });
    expect(mismatchGst.valid).toBe(true);
    expect(mismatchGst.panMismatch).toBe(true);
    expect(mismatchGst.severity).toBe('warning');

    const badChecksum = validateGstin('36AABCT9999K1Z5');
    expect(badChecksum.valid).toBe(false);
    expect(badChecksum.severity).toBe('error');

    const badState = validateGstin('98AABCT9999K1ZC');
    expect(badState.valid).toBe(false);
    expect(badState.severity).toBe('error');
  });

  it('validates and normalizes Indian mobile numbers across 10-digit and +91 formats', () => {
    expect(validateIndianMobile('').valid).toBe(true);
    expect(validateIndianMobile('9848012345')).toMatchObject({ valid: true, normalized: '9848012345' });
    expect(validateIndianMobile('+91 98480-12345')).toMatchObject({ valid: true, normalized: '9848012345' });
    expect(validateIndianMobile('919848012345')).toMatchObject({ valid: true, normalized: '9848012345' });
    expect(validateIndianMobile('09848012345')).toMatchObject({ valid: true, normalized: '9848012345' });
    expect(normalizeIndianMobile('+91 98480 12345')).toBe('9848012345');

    expect(validateIndianMobile('1234567890').valid).toBe(false);
    expect(validateIndianMobile('+1 9848012345').valid).toBe(false);
    expect(validateIndianMobile('98480').valid).toBe(false);
  });
});

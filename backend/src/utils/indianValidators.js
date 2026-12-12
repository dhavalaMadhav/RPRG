/**
 * Indian identifier validation and normalization utilities (PAN, Aadhaar last-4, GSTIN, Mobile).
 * Reference patterns derived from Indian statutory formats and validate-india conventions.
 * Format checks verify structural validity only — not official government identity verification.
 */

export const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
export const AADHAAR_LAST4_REGEX = /^\d{4}$/;
export const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
export const INDIAN_MOBILE_REGEX = /^[6-9]\d{9}$/;

export const PAN_HOLDER_CATEGORIES = Object.freeze({
  P: 'Individual',
  C: 'Company',
  H: 'HUF',
  F: 'Firm / LLP',
  A: 'AOP',
  T: 'Trust',
  B: 'BOI',
  L: 'Local Authority',
  J: 'Artificial Juridical Person',
  G: 'Government',
});

export const GST_STATE_CODES = Object.freeze({
  '01': 'Jammu & Kashmir',
  '02': 'Himachal Pradesh',
  '03': 'Punjab',
  '04': 'Chandigarh',
  '05': 'Uttarakhand',
  '06': 'Haryana',
  '07': 'Delhi',
  '08': 'Rajasthan',
  '09': 'Uttar Pradesh',
  '10': 'Bihar',
  '11': 'Sikkim',
  '12': 'Arunachal Pradesh',
  '13': 'Nagaland',
  '14': 'Manipur',
  '15': 'Mizoram',
  '16': 'Tripura',
  '17': 'Meghalaya',
  '18': 'Assam',
  '19': 'West Bengal',
  '20': 'Jharkhand',
  '21': 'Odisha',
  '22': 'Chhattisgarh',
  '23': 'Madhya Pradesh',
  '24': 'Gujarat',
  '25': 'Daman & Diu',
  '26': 'Dadra & Nagar Haveli and Daman & Diu',
  '27': 'Maharashtra',
  '28': 'Andhra Pradesh (Pre-Division)',
  '29': 'Karnataka',
  '30': 'Goa',
  '31': 'Lakshadweep',
  '32': 'Kerala',
  '33': 'Tamil Nadu',
  '34': 'Puducherry',
  '35': 'Andaman & Nicobar Islands',
  '36': 'Telangana',
  '37': 'Andhra Pradesh',
  '38': 'Ladakh',
  '97': 'Other Territory',
  '99': 'Centre Jurisdiction',
});

const GST_CHECKSUM_CHARSET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export function normalizePan(value) {
  if (!value) return '';
  return String(value).trim().toUpperCase().replace(/\s+/g, '');
}

export function validatePan(value, partyRole = null) {
  const normalized = normalizePan(value);
  if (!normalized) {
    return {
      isEmpty: true,
      valid: true,
      formatValid: true,
      categoryMatch: true,
      normalized: '',
      categoryCode: '',
      categoryLabel: '',
      severity: 'none',
      message: '',
    };
  }

  if (!PAN_REGEX.test(normalized)) {
    return {
      isEmpty: false,
      valid: false,
      formatValid: false,
      categoryMatch: false,
      normalized,
      categoryCode: '',
      categoryLabel: '',
      severity: 'error',
      message: 'Enter a valid 10-character PAN (e.g., ABCDE1234F).',
    };
  }

  const categoryCode = normalized[3];
  const categoryLabel = PAN_HOLDER_CATEGORIES[categoryCode] || '';
  let categoryMatch = true;
  let mismatchMessage = '';

  if (partyRole === 'APPLICANT' || partyRole === 'CO_APPLICANT') {
    if (categoryCode !== 'P') {
      categoryMatch = false;
      mismatchMessage = categoryLabel
        ? `PAN holder category indicates ${categoryLabel} (${categoryCode}), expected Individual (P).`
        : `PAN 4th character (${categoryCode}) is not an Individual (P) holder category.`;
    }
  } else if (partyRole === 'FIRM_COMPANY') {
    if (categoryCode === 'P') {
      categoryMatch = false;
      mismatchMessage = 'PAN holder category indicates Individual (P); expected Firm / Company entity PAN.';
    } else if (!categoryLabel) {
      categoryMatch = false;
      mismatchMessage = `PAN 4th character (${categoryCode}) is not a standard entity holder category.`;
    }
  } else if (!categoryLabel) {
    categoryMatch = false;
    mismatchMessage = `PAN 4th character (${categoryCode}) is not a standard holder category.`;
  }

  if (!categoryMatch) {
    return {
      isEmpty: false,
      valid: true,
      formatValid: true,
      categoryMatch: false,
      normalized,
      categoryCode,
      categoryLabel,
      severity: 'warning',
      message: mismatchMessage,
    };
  }

  return {
    isEmpty: false,
    valid: true,
    formatValid: true,
    categoryMatch: true,
    normalized,
    categoryCode,
    categoryLabel,
    severity: 'success',
    message: `Valid PAN format${categoryLabel ? ` (${categoryLabel})` : ''}`,
  };
}

export function normalizeAadhaarLast4(value) {
  if (!value) return '';
  return String(value).replace(/\s+/g, '').trim();
}

export function validateAadhaarLast4(value) {
  const normalized = normalizeAadhaarLast4(value);
  if (!normalized) {
    return {
      isEmpty: true,
      valid: true,
      normalized: '',
      severity: 'none',
      message: '',
    };
  }

  if (!AADHAAR_LAST4_REGEX.test(normalized)) {
    return {
      isEmpty: false,
      valid: false,
      normalized,
      severity: 'error',
      message: 'Enter exactly the last 4 numeric digits of Aadhaar.',
    };
  }

  return {
    isEmpty: false,
    valid: true,
    normalized,
    severity: 'success',
    message: 'Valid Aadhaar last 4 digits',
  };
}

export function normalizeGstin(value) {
  if (!value) return '';
  return String(value).trim().toUpperCase().replace(/\s+/g, '');
}

/**
 * Computes the 15th Mod-36 check digit for the first 14 characters of a GSTIN.
 */
export function computeGstinCheckDigit(gstin14) {
  if (!gstin14 || gstin14.length < 14) return null;
  const upper = String(gstin14).toUpperCase();
  let sum = 0;

  for (let i = 0; i < 14; i++) {
    const value = GST_CHECKSUM_CHARSET.indexOf(upper[i]);
    if (value === -1) return null;
    const factor = (i % 2) + 1;
    const product = value * factor;
    sum += Math.floor(product / 36) + (product % 36);
  }

  const checkIndex = (36 - (sum % 36)) % 36;
  return GST_CHECKSUM_CHARSET[checkIndex];
}

export function validateGstin(value, { businessPan = '', businessPanMasked = '' } = {}) {
  const normalized = normalizeGstin(value);
  if (!normalized) {
    return {
      isEmpty: true,
      valid: true,
      normalized: '',
      embeddedPan: '',
      stateCode: '',
      stateName: '',
      panMismatch: false,
      severity: 'none',
      message: '',
      warningMessage: '',
    };
  }

  if (normalized.length !== 15 || !GSTIN_REGEX.test(normalized)) {
    return {
      isEmpty: false,
      valid: false,
      normalized,
      embeddedPan: '',
      stateCode: normalized.slice(0, 2),
      stateName: '',
      panMismatch: false,
      severity: 'error',
      message: 'Enter a valid 15-character GSTIN (e.g., 36AABCT9999K1ZC).',
      warningMessage: '',
    };
  }

  const stateCode = normalized.slice(0, 2);
  const stateName = GST_STATE_CODES[stateCode] || '';
  if (!stateName) {
    return {
      isEmpty: false,
      valid: false,
      normalized,
      embeddedPan: normalized.slice(2, 12),
      stateCode,
      stateName: '',
      panMismatch: false,
      severity: 'error',
      message: `Invalid GST state code "${stateCode}".`,
      warningMessage: '',
    };
  }

  const expectedCheckDigit = computeGstinCheckDigit(normalized.slice(0, 14));
  if (!expectedCheckDigit || normalized[14] !== expectedCheckDigit) {
    return {
      isEmpty: false,
      valid: false,
      normalized,
      embeddedPan: normalized.slice(2, 12),
      stateCode,
      stateName,
      panMismatch: false,
      severity: 'error',
      message: 'Invalid GSTIN checksum character.',
      warningMessage: '',
    };
  }

  const embeddedPan = normalized.slice(2, 12);
  let panMismatch = false;
  let warningMessage = '';

  const cleanBusinessPan = normalizePan(businessPan);
  if (cleanBusinessPan.length === 10) {
    if (cleanBusinessPan !== embeddedPan) {
      panMismatch = true;
      warningMessage = `Embedded PAN (${embeddedPan}) does not match the Firm / Company PAN.`;
    }
  } else if (businessPanMasked && businessPanMasked.length >= 4 && !businessPanMasked.endsWith('****')) {
    const maskedTail = businessPanMasked.slice(-4).toUpperCase();
    if (/^[0-9A-Z]{4}$/.test(maskedTail) && embeddedPan.slice(-4) !== maskedTail) {
      panMismatch = true;
      warningMessage = `Embedded PAN (${embeddedPan}) does not match the stored Firm / Company PAN.`;
    }
  }

  return {
    isEmpty: false,
    valid: true,
    normalized,
    embeddedPan,
    stateCode,
    stateName,
    panMismatch,
    severity: panMismatch ? 'warning' : 'success',
    message: `Valid GSTIN (${stateName})`,
    warningMessage,
  };
}

/**
 * Normalizes a valid (or partially typed) Indian mobile input to 10-digit canonical form when possible.
 * Preserves search queries cleanly while supporting +91, 91, and leading 0 prefixes.
 */
export function normalizeIndianMobile(value) {
  if (!value) return '';
  const digits = String(value).replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export function validateIndianMobile(value) {
  const raw = String(value || '').trim();
  if (!raw) {
    return {
      isEmpty: true,
      valid: true,
      normalized: '',
      severity: 'none',
      message: '',
    };
  }

  if (!/^[+]?[\d\s\-()]+$/.test(raw)) {
    return {
      isEmpty: false,
      valid: false,
      normalized: '',
      severity: 'error',
      message: 'Enter a valid 10-digit Indian mobile number or +91 format.',
    };
  }

  const digits = raw.replace(/\D/g, '');
  let normalized = '';

  if (raw.startsWith('+')) {
    if (digits.length === 12 && digits.startsWith('91')) {
      normalized = digits.slice(2);
    }
  } else if (digits.length === 10) {
    normalized = digits;
  } else if (digits.length === 12 && digits.startsWith('91')) {
    normalized = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    normalized = digits.slice(1);
  }

  if (!INDIAN_MOBILE_REGEX.test(normalized)) {
    return {
      isEmpty: false,
      valid: false,
      normalized: '',
      severity: 'error',
      message: 'Enter a valid 10-digit Indian mobile number starting with 6–9 (or +91 format).',
    };
  }

  return {
    isEmpty: false,
    valid: true,
    normalized,
    severity: 'success',
    message: 'Valid Indian mobile number',
  };
}

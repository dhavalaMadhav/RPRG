import mongoose from 'mongoose';
import Decimal from 'decimal.js';

/**
 * Converts numeric string or number to Mongoose Decimal128.
 * Returns null if input is null, undefined, or empty string (unknown is NOT zero).
 */
export function toDecimal128(value) {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const str = String(value).trim();
  if (!str) return null;
  const dec = new Decimal(str);
  return mongoose.Types.Decimal128.fromString(dec.toFixed());
}

/**
 * Serializes Decimal128 (or Decimal) to a canonical decimal string.
 */
export function decimalToString(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'object' && value.$numberDecimal !== undefined) {
    return value.$numberDecimal;
  }
  if (typeof value === 'object' && typeof value.toString === 'function') {
    return value.toString();
  }
  return String(value);
}

/**
 * Sums an array of Decimal128/string values using exact decimal arithmetic.
 */
export function sumDecimals(values) {
  let total = new Decimal(0);
  let hasAny = false;
  for (const val of values) {
    const str = decimalToString(val);
    if (str !== null && str !== '') {
      total = total.plus(new Decimal(str));
      hasAny = true;
    }
  }
  return hasAny ? total.toFixed() : null;
}

/**
 * Formats a decimal string as Indian Rupees (e.g. ₹25,00,000.00 or ₹25,00,000).
 */
export function formatINR(value, { showDecimals = false } = {}) {
  const str = decimalToString(value);
  if (str === null || str === '') return 'Not provided';
  const dec = new Decimal(str);
  const fixed = showDecimals ? dec.toFixed(2) : dec.toFixed(0);
  const [intPart, decPart] = fixed.split('.');
  const isNeg = intPart.startsWith('-');
  const digits = isNeg ? intPart.slice(1) : intPart;

  let formattedInt = digits;
  if (digits.length > 3) {
    const lastThree = digits.slice(-3);
    const rest = digits.slice(0, -3);
    formattedInt = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + lastThree;
  }
  const sign = isNeg ? '-' : '';
  return showDecimals && decPart ? `${sign}₹${formattedInt}.${decPart}` : `${sign}₹${formattedInt}`;
}

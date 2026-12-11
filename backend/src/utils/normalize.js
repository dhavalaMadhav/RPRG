/**
 * Normalizes a display name for exact/indexed prefix matching.
 * Preserves Unicode (English, Telugu, Hindi) while collapsing whitespace and lowercasing Latin chars.
 */
export function normalizeName(name) {
  if (!name) return '';
  return String(name).trim().replace(/\s+/g, ' ').toLowerCase();
}

/**
 * Phonetic normalization for Indian name spelling variants (e.g. Reddy <-> Reddi, Choudhary <-> Chowdary).
 * Operates on ASCII/Latin segments while leaving Telugu/Hindi scripts untouched.
 */
export function phoneticNormalizeIndianName(name) {
  if (!name) return '';
  let s = normalizeName(name);
  // Common Indian transliteration equivalences
  s = s
    .replace(/ddi\b/g, 'ddy')
    .replace(/reddi\b/g, 'reddy')
    .replace(/chowd/g, 'choud')
    .replace(/chaud/g, 'choud')
    .replace(/shri/g, 'sri')
    .replace(/krishen/g, 'kishan')
    .replace(/krishn/g, 'kishn')
    .replace(/oo/g, 'u')
    .replace(/ee/g, 'i')
    .replace(/aa/g, 'a')
    .replace(/ph/g, 'f')
    .replace(/bh/g, 'b')
    .replace(/dh/g, 'd')
    .replace(/th/g, 't')
    .replace(/kh/g, 'k')
    .replace(/gh/g, 'g')
    .replace(/v/g, 'w')
    .replace(/z/g, 's')
    .replace(/(.)\1+/g, '$1');
  return s;
}

/**
 * Computes normalized Levenshtein similarity [0..1] between two strings.
 */
export function stringSimilarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const m = a.length;
  const n = b.length;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  const dist = dp[m][n];
  return 1 - dist / Math.max(m, n);
}

/**
 * Normalizes an Indian mobile number to its 10-digit canonical form when possible.
 */
export function normalizeMobile(mobile) {
  if (!mobile) return '';
  const digits = String(mobile).replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

/**
 * Preserves subdivisions like 125/2A while stripping whitespace and uppercasing for comparison.
 */
export function normalizeSurveyNumber(syNo) {
  if (!syNo) return '';
  return String(syNo).trim().replace(/\s+/g, '').toUpperCase();
}

export function escapeRegex(str) {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

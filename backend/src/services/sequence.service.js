import { NumberSequence } from '../models/index.js';
import { getKolkataYear } from '../utils/date.js';

/**
 * Generates atomic sequential record numbers like RPRG/LP/2026/0001 or RPRG/PD/2026/0001.
 * Uses Asia/Kolkata calendar year and supports >9999 without collisions.
 */
export async function generateNextNumber(prefix, { session = null, date = new Date() } = {}) {
  const year = getKolkataYear(date);
  const options = {
    upsert: true,
    new: true,
    setDefaultsOnInsert: true,
  };
  if (session) {
    options.session = session;
  }

  const doc = await NumberSequence.findOneAndUpdate(
    { prefix, year },
    { $inc: { seq: 1 } },
    options
  );

  const padded = String(doc.seq).padStart(4, '0');
  return `${prefix}/${year}/${padded}`;
}

const TIMEZONE = 'Asia/Kolkata';

export function getKolkataYear(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-IN', {
    timeZone: TIMEZONE,
    year: 'numeric',
  }).formatToParts(date);
  const yearPart = parts.find((p) => p.type === 'year');
  return Number(yearPart.value);
}

export function formatIndianDate(date, { includeTime = false } = {}) {
  if (!date) return '';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  const opts = {
    timeZone: TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  };
  if (includeTime) {
    opts.hour = '2-digit';
    opts.minute = '2-digit';
    opts.hour12 = true;
  }
  return new Intl.DateTimeFormat('en-IN', opts).format(d);
}

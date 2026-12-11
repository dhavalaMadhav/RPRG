const TIMEZONE = 'Asia/Kolkata';

export function formatINR(value, { compact = false, showDecimals = false } = {}) {
  if (value === null || value === undefined || value === '') return 'Not provided';
  const numStr = String(value).replace(/,/g, '').trim();
  const num = Number(numStr);
  if (Number.isNaN(num)) return String(value);

  if (compact) {
    const abs = Math.abs(num);
    if (abs >= 1e7) {
      return `₹${(num / 1e7).toFixed(2)} Cr`;
    }
    if (abs >= 1e5) {
      return `₹${(num / 1e5).toFixed(2)} L`;
    }
  }

  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(num);
}

export function formatDate(date, { includeTime = false } = {}) {
  if (!date) return '—';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '—';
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

export function toDateInputValue(date) {
  if (!date) return '';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().slice(0, 10);
}

const ROLE_LABELS = {
  SUPER_ADMIN: 'Super Admin',
  EDITOR: 'Editor',
  VIEWER: 'Viewer',
};

export function formatRole(role) {
  if (!role) return '—';
  return ROLE_LABELS[role] || role;
}

export function formatFileSize(bytes) {
  if (!bytes && bytes !== 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

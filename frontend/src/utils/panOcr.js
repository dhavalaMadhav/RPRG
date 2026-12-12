import { createWorker } from 'tesseract.js';
import { PAN_HOLDER_CATEGORIES, PAN_REGEX } from './indianValidators.js';

export const ALLOWED_PAN_IMAGE_MIMES = new Set(['image/jpeg', 'image/png']);
export const MAX_PAN_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

const LETTER_FROM_OCR = {
  '0': 'O',
  '1': 'I',
  '2': 'Z',
  '5': 'S',
  '8': 'B',
};

const DIGIT_FROM_OCR = {
  O: '0',
  Q: '0',
  D: '0',
  I: '1',
  L: '1',
  Z: '2',
  S: '5',
  G: '6',
  B: '8',
};

function readSliceAsBytes(file, length = 8) {
  const slice = file.slice(0, length);
  if (typeof slice.arrayBuffer === 'function') {
    return slice.arrayBuffer().then((buf) => new Uint8Array(buf));
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result));
    reader.onerror = () => reject(reader.error || new Error('Read failed'));
    reader.readAsArrayBuffer(slice);
  });
}

/**
 * Validates file type, size, and actual JPEG/PNG magic bytes before running local OCR.
 */
export async function validatePanImageFile(file) {
  if (!file) {
    return { valid: false, message: 'No file selected.' };
  }

  const ext = (file.name || '').toLowerCase();
  const hasAllowedExt = ext.endsWith('.jpg') || ext.endsWith('.jpeg') || ext.endsWith('.png');
  const hasAllowedMime = !file.type || ALLOWED_PAN_IMAGE_MIMES.has(file.type);

  if (!hasAllowedExt || !hasAllowedMime) {
    return { valid: false, message: 'Only JPG, JPEG, or PNG images are supported.' };
  }

  if (file.size <= 0) {
    return { valid: false, message: 'Selected image file is empty.' };
  }

  if (file.size > MAX_PAN_IMAGE_BYTES) {
    return { valid: false, message: 'Image must be 10 MB or smaller.' };
  }

  try {
    const header = await readSliceAsBytes(file, 8);
    const isJpeg = header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
    const isPng =
      header[0] === 0x89 &&
      header[1] === 0x50 &&
      header[2] === 0x4e &&
      header[3] === 0x47 &&
      header[4] === 0x0d &&
      header[5] === 0x0a &&
      header[6] === 0x1a &&
      header[7] === 0x0a;

    if (!isJpeg && !isPng) {
      return { valid: false, message: 'Invalid image file signature. Upload a valid JPG or PNG image.' };
    }
  } catch {
    return { valid: false, message: 'Unable to read image file for validation.' };
  }

  return { valid: true, message: '' };
}

function normalizeOcrPanCandidate(token) {
  if (!token || token.length !== 10) return '';
  let out = '';
  for (let i = 0; i < 10; i++) {
    const ch = token[i];
    if (i < 5 || i === 9) {
      out += /[A-Z]/.test(ch) ? ch : LETTER_FROM_OCR[ch] || ch;
    } else {
      out += /[0-9]/.test(ch) ? ch : DIGIT_FROM_OCR[ch] || ch;
    }
  }
  return PAN_REGEX.test(out) ? out : '';
}

/**
 * Extracts only a matching 10-character PAN number from raw OCR text.
 * Never retains names, dates of birth, father's names, or other document text.
 */
export function extractPanFromText(rawText) {
  if (!rawText) return '';
  const upper = String(rawText).toUpperCase().replace(/[^A-Z0-9\s]/g, ' ');

  const exactMatches = upper.match(/\b[A-Z]{5}[0-9]{4}[A-Z]\b/g) || [];
  const preferredExact = exactMatches.find((m) => Boolean(PAN_HOLDER_CATEGORIES[m[3]]));
  if (preferredExact) return preferredExact;
  if (exactMatches.length > 0) return exactMatches[0];

  const compactTokens = upper.match(/\b[A-Z0-9]{10}\b/g) || [];
  const repaired = compactTokens
    .map(normalizeOcrPanCandidate)
    .filter(Boolean);
  const preferredRepaired = repaired.find((m) => Boolean(PAN_HOLDER_CATEGORIES[m[3]]));
  return preferredRepaired || repaired[0] || '';
}

async function preprocessImageForOcr(file) {
  if (typeof createImageBitmap !== 'function' || typeof document === 'undefined') {
    return file;
  }

  let bitmap = null;
  try {
    bitmap = await createImageBitmap(file);
    const maxDim = 1600;
    const minDim = 900;
    const largest = Math.max(bitmap.width, bitmap.height) || 1;
    let scale = 1;
    if (largest > maxDim) scale = maxDim / largest;
    else if (largest < minDim) scale = Math.min(2.5, minDim / largest);

    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);

    const imgData = ctx.getImageData(0, 0, width, height);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const contrasted = Math.max(0, Math.min(255, (gray - 128) * 1.25 + 128));
      data[i] = contrasted;
      data[i + 1] = contrasted;
      data[i + 2] = contrasted;
    }
    ctx.putImageData(imgData, 0, 0);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    return blob || file;
  } catch {
    return file;
  } finally {
    bitmap?.close?.();
  }
}

/**
 * Runs local Tesseract.js OCR using locally hosted assets under /assets/ocr/.
 * Never transmits the image to external servers or writes confidential data to storage.
 */
export async function extractPanNumberFromImage(file) {
  const input = await preprocessImageForOcr(file);
  const worker = await createWorker('eng', 1, {
    workerPath: '/assets/ocr/worker.min.js',
    corePath: '/assets/ocr/core',
    langPath: '/assets/ocr/lang',
    workerBlobURL: false,
    cacheMethod: 'none',
    gzip: true,
  });

  try {
    await worker.setParameters({
      tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 \n',
      preserve_interword_spaces: '1',
    });
    const { data } = await worker.recognize(input);
    const panNumber = extractPanFromText(data?.text || '');
    return {
      panNumber,
      confidence: typeof data?.confidence === 'number' ? Math.round(data.confidence) : 0,
    };
  } finally {
    await worker.terminate();
  }
}

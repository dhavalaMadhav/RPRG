/**
 * Non-sensitive multi-step form navigation persistence (currentStep, completedSteps, draftId).
 * Strictly excludes PAN, Aadhaar, GSTIN, mobile numbers, financials, documents, or tokens.
 * Keys are isolated by authenticated userId, formType ('proposal' | 'property'), and recordScope.
 */

const STORAGE_PREFIX = 'rprg:form-progress';
const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export function buildFormProgressKey(userId, formType, recordScope = 'new') {
  if (!userId || !formType) return '';
  return `${STORAGE_PREFIX}:${String(userId)}:${String(formType)}:${String(recordScope || 'new')}`;
}

export function loadFormProgress(userId, formType, recordScope = 'new') {
  const key = buildFormProgressKey(userId, formType, recordScope);
  if (!key || typeof window === 'undefined' || !window.localStorage) return null;

  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;

    const draftId =
      typeof parsed.draftId === 'string' && OBJECT_ID_REGEX.test(parsed.draftId)
        ? parsed.draftId
        : null;
    const currentStep =
      Number.isInteger(parsed.currentStep) && parsed.currentStep >= 0 ? parsed.currentStep : 0;
    const completedSteps = Array.isArray(parsed.completedSteps)
      ? parsed.completedSteps.map(Boolean)
      : [];

    return {
      draftId,
      currentStep,
      completedSteps,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    };
  } catch {
    return null;
  }
}

export function saveFormProgress(userId, formType, recordScope = 'new', state = {}) {
  const key = buildFormProgressKey(userId, formType, recordScope);
  if (!key || typeof window === 'undefined' || !window.localStorage) return;

  const sanitized = {
    draftId:
      typeof state.draftId === 'string' && OBJECT_ID_REGEX.test(state.draftId)
        ? state.draftId
        : null,
    currentStep:
      Number.isInteger(state.currentStep) && state.currentStep >= 0 ? state.currentStep : 0,
    completedSteps: Array.isArray(state.completedSteps)
      ? state.completedSteps.map(Boolean)
      : [],
    updatedAt: new Date().toISOString(),
  };

  try {
    window.localStorage.setItem(key, JSON.stringify(sanitized));
  } catch {
    // Ignore storage quota or private browsing errors cleanly
  }
}

export function clearFormProgress(userId, formType, recordScope = 'new') {
  const key = buildFormProgressKey(userId, formType, recordScope);
  if (!key || typeof window === 'undefined' || !window.localStorage) return;

  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage access errors cleanly
  }
}

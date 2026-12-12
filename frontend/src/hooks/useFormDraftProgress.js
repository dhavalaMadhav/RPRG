import { useCallback, useEffect, useRef, useState } from 'react';
import {
  clearFormProgress,
  loadFormProgress,
  saveFormProgress,
} from '../utils/formProgress.js';
import { extractApiError } from '../services/apiClient.js';

const AUTOSAVE_DEBOUNCE_MS = 1100;

/**
 * Coordinates non-sensitive localStorage step tracking alongside debounced authenticated
 * backend MongoDB draft persistence, single-flight concurrency safety, and draft discard.
 */
export function useFormDraftProgress({
  userId,
  formType,
  routeRecordId = null,
  recordScope = 'new',
  totalSteps = 8,
  loadedRecordStatus = null,
  serializeDraft,
  saveDraftApi,
  discardDraftApi,
  onDraftSaved,
}) {
  const initialProgress = userId ? loadFormProgress(userId, formType, recordScope) : null;

  const [step, setStepState] = useState(() => {
    const s = initialProgress?.currentStep ?? 0;
    return Math.min(Math.max(0, s), Math.max(0, totalSteps - 1));
  });
  const [restoredDraftId, setRestoredDraftId] = useState(() =>
    !routeRecordId ? initialProgress?.draftId || null : null
  );
  const [activeDraftId, setActiveDraftId] = useState(() => routeRecordId || initialProgress?.draftId || null);
  const [persistedCompleted, setPersistedCompleted] = useState(
    () => initialProgress?.completedSteps || []
  );

  const [saveState, setSaveState] = useState('idle'); // 'idle' | 'saving' | 'saved' | 'error'
  const [saveError, setSaveError] = useState('');
  const [lastSavedAt, setLastSavedAt] = useState(null);
  const [discarding, setDiscarding] = useState(false);

  const stepRef = useRef(step);
  const completedRef = useRef(persistedCompleted);
  const activeDraftIdRef = useRef(routeRecordId || initialProgress?.draftId || null);
  const versionRef = useRef(1);
  const debounceTimerRef = useRef(null);
  const isDirtyRef = useRef(false);
  const inFlightRef = useRef(null);
  const resaveQueuedRef = useRef(false);
  const loadedHydratedScopeRef = useRef('');

  // Keep refs synchronized
  const serializeRef = useRef(serializeDraft);
  serializeRef.current = serializeDraft;
  const saveApiRef = useRef(saveDraftApi);
  saveApiRef.current = saveDraftApi;
  const onSavedRef = useRef(onDraftSaved);
  onSavedRef.current = onDraftSaved;

  // Never auto-save over an already-submitted ACTIVE record
  const isSubmittedRecord = Boolean(routeRecordId && loadedRecordStatus && loadedRecordStatus !== 'DRAFT');
  const canAutoSave = Boolean(userId) && !isSubmittedRecord;
  const canAutoSaveRef = useRef(canAutoSave);
  canAutoSaveRef.current = canAutoSave;

  // Hydrate saved navigation progress when userId/scope becomes available
  useEffect(() => {
    if (!userId) return;
    const scopeKey = `${userId}:${formType}:${recordScope}`;
    if (loadedHydratedScopeRef.current === scopeKey) return;
    loadedHydratedScopeRef.current = scopeKey;

    const saved = loadFormProgress(userId, formType, recordScope);
    if (saved) {
      const clamped = Math.min(Math.max(0, saved.currentStep), Math.max(0, totalSteps - 1));
      stepRef.current = clamped;
      setStepState(clamped);
      if (Array.isArray(saved.completedSteps)) {
        completedRef.current = saved.completedSteps;
        setPersistedCompleted(saved.completedSteps);
      }
      if (!routeRecordId && saved.draftId) {
        activeDraftIdRef.current = saved.draftId;
        setRestoredDraftId(saved.draftId);
        setActiveDraftId(saved.draftId);
        setSaveState('saved');
      }
    }
  }, [userId, formType, recordScope, routeRecordId, totalSteps]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  const persistNavigationState = useCallback(
    (nextStep = stepRef.current, nextCompleted = completedRef.current, nextDraftId = activeDraftIdRef.current) => {
      if (!userId) return;
      saveFormProgress(userId, formType, recordScope, {
        draftId: !routeRecordId ? nextDraftId : null,
        currentStep: nextStep,
        completedSteps: nextCompleted,
      });
    },
    [userId, formType, recordScope, routeRecordId]
  );

  const executeAutoSave = useCallback(async () => {
    if (!canAutoSaveRef.current || !isDirtyRef.current) return null;

    if (inFlightRef.current) {
      resaveQueuedRef.current = true;
      return inFlightRef.current;
    }

    const run = async () => {
      try {
        do {
          resaveQueuedRef.current = false;
          if (!isDirtyRef.current || !canAutoSaveRef.current) break;

          isDirtyRef.current = false;
          setSaveState('saving');
          setSaveError('');

          const payload = serializeRef.current();
          const saved = await saveApiRef.current(
            activeDraftIdRef.current,
            payload,
            versionRef.current
          );

          if (saved) {
            if (!routeRecordId && saved.id) {
              activeDraftIdRef.current = saved.id;
              setActiveDraftId(saved.id);
            }
            if (saved.version) {
              versionRef.current = saved.version;
            }
            onSavedRef.current?.(saved);
            persistNavigationState(stepRef.current, completedRef.current, activeDraftIdRef.current);
            setSaveState('saved');
            setLastSavedAt(new Date());
          }
        } while (resaveQueuedRef.current || (isDirtyRef.current && canAutoSaveRef.current));
      } catch (err) {
        setSaveState('error');
        setSaveError(extractApiError(err, 'Unable to auto-save draft.'));
      } finally {
        inFlightRef.current = null;
      }
    };

    const promise = run();
    inFlightRef.current = promise;
    return promise;
  }, [persistNavigationState, routeRecordId]);

  const flushAutoSave = useCallback(async () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    return executeAutoSave();
  }, [executeAutoSave]);

  const markDirty = useCallback(
    (nextCompleted = completedRef.current) => {
      if (Array.isArray(nextCompleted)) {
        completedRef.current = nextCompleted;
      }
      isDirtyRef.current = true;
      persistNavigationState(stepRef.current, completedRef.current, activeDraftIdRef.current);

      if (!canAutoSaveRef.current) return;

      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      debounceTimerRef.current = setTimeout(() => {
        debounceTimerRef.current = null;
        executeAutoSave();
      }, AUTOSAVE_DEBOUNCE_MS);
    },
    [executeAutoSave, persistNavigationState]
  );

  const goToStep = useCallback(
    (nextStep) => {
      const clamped = Math.min(Math.max(0, nextStep), Math.max(0, totalSteps - 1));
      if (clamped === stepRef.current) return;
      stepRef.current = clamped;
      setStepState(clamped);
      persistNavigationState(clamped, completedRef.current, activeDraftIdRef.current);
      if (isDirtyRef.current && canAutoSaveRef.current) {
        flushAutoSave();
      }
    },
    [flushAutoSave, persistNavigationState, totalSteps]
  );

  const syncCompletedSteps = useCallback(
    (nextCompleted) => {
      const prev = completedRef.current;
      const changed =
        prev.length !== nextCompleted.length ||
        nextCompleted.some((v, idx) => Boolean(v) !== Boolean(prev[idx]));
      if (!changed) return;

      completedRef.current = nextCompleted;
      setPersistedCompleted(nextCompleted);
      persistNavigationState(stepRef.current, nextCompleted, activeDraftIdRef.current);
    },
    [persistNavigationState]
  );

  const syncServerVersion = useCallback((ver, serverId = null) => {
    if (ver) versionRef.current = ver;
    if (serverId) {
      activeDraftIdRef.current = serverId;
      setActiveDraftId(serverId);
    }
  }, []);

  const invalidateStaleRestoredDraft = useCallback(() => {
    activeDraftIdRef.current = null;
    versionRef.current = 1;
    setRestoredDraftId(null);
    setActiveDraftId(null);
    setSaveState('idle');
    stepRef.current = 0;
    setStepState(0);
    completedRef.current = [];
    setPersistedCompleted([]);
    if (userId) {
      clearFormProgress(userId, formType, recordScope);
    }
  }, [formType, recordScope, userId]);

  const beforeManualSave = useCallback(async () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    resaveQueuedRef.current = false;
    isDirtyRef.current = false;
    if (inFlightRef.current) {
      await inFlightRef.current.catch(() => {});
    }
    return {
      targetId: routeRecordId || activeDraftIdRef.current,
      version: versionRef.current,
    };
  }, [routeRecordId]);

  const handleManualSaveSuccess = useCallback(
    (saved) => {
      if (saved?.version) {
        versionRef.current = saved.version;
      }
      if (saved?.recordStatus === 'ACTIVE') {
        isDirtyRef.current = false;
        activeDraftIdRef.current = routeRecordId || null;
        if (userId) {
          clearFormProgress(userId, formType, recordScope);
        }
      } else if (saved?.id) {
        if (!routeRecordId) {
          activeDraftIdRef.current = saved.id;
          setActiveDraftId(saved.id);
        }
        persistNavigationState(stepRef.current, completedRef.current, saved.id);
        setSaveState('saved');
        setLastSavedAt(new Date());
      }
    },
    [formType, persistNavigationState, recordScope, routeRecordId, userId]
  );

  const discardDraft = useCallback(async () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    resaveQueuedRef.current = false;
    isDirtyRef.current = false;
    setDiscarding(true);
    try {
      if (inFlightRef.current) {
        await inFlightRef.current.catch(() => {});
      }
      const targetId = routeRecordId || activeDraftIdRef.current;
      if (targetId && discardDraftApi && !isSubmittedRecord) {
        await discardDraftApi(targetId);
      }
      if (userId) {
        clearFormProgress(userId, formType, recordScope);
      }
      activeDraftIdRef.current = null;
      versionRef.current = 1;
      setRestoredDraftId(null);
      setActiveDraftId(null);
      setSaveState('idle');
      setSaveError('');
      setLastSavedAt(null);
      stepRef.current = 0;
      setStepState(0);
      completedRef.current = [];
      setPersistedCompleted([]);
    } finally {
      setDiscarding(false);
    }
  }, [discardDraftApi, formType, isSubmittedRecord, recordScope, routeRecordId, userId]);

  return {
    step,
    goToStep,
    restoredDraftId,
    activeDraftId,
    persistedCompleted,
    saveState,
    saveError,
    lastSavedAt,
    discarding,
    canAutoSave,
    isSubmittedRecord,
    markDirty,
    flushAutoSave,
    retryAutoSave: () => {
      isDirtyRef.current = true;
      return flushAutoSave();
    },
    syncCompletedSteps,
    syncServerVersion,
    invalidateStaleRestoredDraft,
    beforeManualSave,
    handleManualSaveSuccess,
    discardDraft,
  };
}

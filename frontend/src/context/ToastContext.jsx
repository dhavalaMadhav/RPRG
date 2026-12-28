import { createContext, useContext, useState, useCallback, useMemo } from 'react';
import { Check, AlertCircle, Info, AlertTriangle, X } from 'lucide-react';

const ToastContext = createContext(null);

const REDUNDANT_TITLES = new Set(['success', 'error', 'notice', 'info']);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    ({ title = '', message, type = 'info', duration = 4500 }) => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
      setToasts((prev) => [...prev, { id, title, message, type }]);
      if (duration > 0) {
        setTimeout(() => removeToast(id), duration);
      }
    },
    [removeToast]
  );

  const toast = useMemo(
    () => ({
      success: (message, title = '') => addToast({ title, message, type: 'success' }),
      error: (message, title = '') => addToast({ title, message, type: 'error', duration: 6000 }),
      warning: (message, title = '') => addToast({ title, message, type: 'warning' }),
      info: (message, title = '') => addToast({ title, message, type: 'info' }),
    }),
    [addToast]
  );

  const icons = {
    success: (
      <span className="w-6 h-6 rounded-full bg-success-bg text-success flex items-center justify-center shrink-0">
        <Check className="w-3.5 h-3.5" strokeWidth={2.25} />
      </span>
    ),
    error: (
      <span className="w-6 h-6 rounded-full bg-danger-bg text-danger flex items-center justify-center shrink-0">
        <AlertCircle className="w-3.5 h-3.5" strokeWidth={2} />
      </span>
    ),
    warning: (
      <span className="w-6 h-6 rounded-full bg-warning-bg text-warning flex items-center justify-center shrink-0">
        <AlertTriangle className="w-3.5 h-3.5" strokeWidth={2} />
      </span>
    ),
    info: (
      <span className="w-6 h-6 rounded-full bg-info-bg text-info flex items-center justify-center shrink-0">
        <Info className="w-3.5 h-3.5" strokeWidth={2} />
      </span>
    ),
  };

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2 max-w-[380px] pointer-events-none no-print"
      >
        {toasts.map((t) => {
          const cleanTitle = (t.title || '').trim();
          const showTitle =
            Boolean(cleanTitle) &&
            (!t.message || !REDUNDANT_TITLES.has(cleanTitle.toLowerCase()));

          return (
            <div
              key={t.id}
              role="status"
              className={`pointer-events-auto bg-toast-bg border border-toast-border rounded-[11px] shadow-panel-md px-3.5 py-2.5 flex ${
                showTitle ? 'items-start' : 'items-center'
              } gap-2.5 min-w-[240px] max-w-full transition-all duration-[180ms] ease-swiss-out`}
            >
              {icons[t.type]}
              <div className="flex-1 min-w-0">
                {showTitle && (
                  <p className="text-[14px] font-medium text-ink-primary leading-[1.35]">
                    {cleanTitle}
                  </p>
                )}
                {t.message && (
                  <p
                    className={`text-[14px] leading-[1.4] break-words ${
                      showTitle ? 'text-ink-secondary mt-0.5 text-[13px]' : 'text-ink-primary'
                    }`}
                  >
                    {t.message}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => removeToast(t.id)}
                aria-label="Dismiss notification"
                className="text-ink-disabled hover:text-ink-secondary p-1 rounded-[6px] hover:bg-surface-hover transition-colors duration-[150ms] shrink-0"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}

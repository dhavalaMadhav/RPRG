import { Fragment, useState } from 'react';
import { Dialog as HeadlessDialog, Transition } from '@headlessui/react';
import { X } from 'lucide-react';
import { Button } from './Button.jsx';
import { Textarea } from './FormControls.jsx';

export function Dialog({ open, onClose, title, description = '', maxWidth = 'max-w-lg', children }) {
  return (
    <Transition appear show={Boolean(open)} as={Fragment}>
      <HeadlessDialog as="div" className="relative z-50" onClose={onClose}>
        <Transition.Child
          as={Fragment}
          enter="ease-out duration-[240ms]"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-[180ms]"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-black/30 dark:bg-black/70" />
        </Transition.Child>

        <div className="fixed inset-0 overflow-y-auto p-4 sm:p-6">
          <div className="flex min-h-full items-center justify-center">
            <Transition.Child
              as={Fragment}
              enter="ease-out duration-[240ms]"
              enterFrom="opacity-0 scale-95"
              enterTo="opacity-100 scale-100"
              leave="ease-in duration-[180ms]"
              leaveFrom="opacity-100 scale-100"
              leaveTo="opacity-0 scale-95"
            >
              <HeadlessDialog.Panel
                className={`w-full ${maxWidth} rounded-[12px] bg-surface-elevated border border-line shadow-panel-lg p-6 text-left transition-all`}
              >
                <div className="flex items-start justify-between gap-4 pb-4 border-b border-divider">
                  <div>
                    <HeadlessDialog.Title className="text-[20px] font-normal tracking-[-0.4px] text-ink-primary leading-[1.3]">
                      {title}
                    </HeadlessDialog.Title>
                    {description && (
                      <p className="text-[14px] text-ink-secondary mt-1">{description}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close dialog"
                    className="p-1.5 rounded-[6px] text-ink-muted hover:text-ink-primary hover:bg-surface-hover transition-colors"
                  >
                    <X className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </div>
                <div className="mt-5">{children}</div>
              </HeadlessDialog.Panel>
            </Transition.Child>
          </div>
        </div>
      </HeadlessDialog>
    </Transition>
  );
}

export function ConfirmationDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel = 'Confirm',
  variant = 'danger',
  requireReason = false,
  reasonLabel = 'Reason',
  loading = false,
}) {
  const [reason, setReason] = useState('');

  const handleConfirm = async () => {
    await onConfirm(reason);
    setReason('');
  };

  return (
    <Dialog open={open} onClose={onClose} title={title} maxWidth="max-w-md">
      <p className="text-[15px] text-ink-secondary leading-[1.5]">{message}</p>
      {requireReason && (
        <div className="mt-4">
          <Textarea
            label={reasonLabel}
            required
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Enter a clear reason for audit trail..."
          />
        </div>
      )}
      <div className="mt-6 flex justify-end gap-2.5">
        <Button variant="secondary" onClick={onClose} disabled={loading}>
          Cancel
        </Button>
        <Button
          variant={variant}
          loading={loading}
          disabled={requireReason && reason.trim().length < 3}
          onClick={handleConfirm}
        >
          {confirmLabel}
        </Button>
      </div>
    </Dialog>
  );
}

export function Drawer({ open, onClose, title, children }) {
  return (
    <Transition appear show={Boolean(open)} as={Fragment}>
      <HeadlessDialog as="div" className="relative z-50" onClose={onClose}>
        <div className="fixed inset-0 bg-black/25 dark:bg-black/70" />
        <div className="fixed inset-0 overflow-hidden">
          <div className="absolute inset-y-0 right-0 flex max-w-full pl-10">
            <Transition.Child
              as={Fragment}
              enter="transform transition ease-out duration-[260ms]"
              enterFrom="translate-x-full"
              enterTo="translate-x-0"
              leave="transform transition ease-in duration-[200ms]"
              leaveFrom="translate-x-0"
              leaveTo="translate-x-full"
            >
              <HeadlessDialog.Panel className="w-screen max-w-xl bg-surface-elevated border-l border-line shadow-panel-lg flex flex-col">
                <div className="flex items-center justify-between px-6 py-4 border-b border-line">
                  <HeadlessDialog.Title className="text-[18px] font-bold text-ink-primary">
                    {title}
                  </HeadlessDialog.Title>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close drawer"
                    className="p-1.5 rounded-[6px] text-ink-muted hover:text-ink-primary hover:bg-surface-hover transition-colors"
                  >
                    <X className="w-4 h-4" strokeWidth={1.75} />
                  </button>
                </div>
                <div className="flex-1 overflow-y-auto p-6">{children}</div>
              </HeadlessDialog.Panel>
            </Transition.Child>
          </div>
        </div>
      </HeadlessDialog>
    </Transition>
  );
}

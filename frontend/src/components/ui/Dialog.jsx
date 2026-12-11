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
          enter="ease-out duration-150"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-100"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-black/35 backdrop-blur-[1px]" />
        </Transition.Child>

        <div className="fixed inset-0 overflow-y-auto p-4 sm:p-6">
          <div className="flex min-h-full items-center justify-center">
            <Transition.Child
              as={Fragment}
              enter="ease-out duration-150"
              enterFrom="opacity-0 scale-95"
              enterTo="opacity-100 scale-100"
              leave="ease-in duration-100"
              leaveFrom="opacity-100 scale-100"
              leaveTo="opacity-0 scale-95"
            >
              <HeadlessDialog.Panel
                className={`w-full ${maxWidth} rounded-2xl bg-surface border border-line shadow-xl p-6 text-left transition-all`}
              >
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <HeadlessDialog.Title className="text-lg font-semibold text-ink-primary">
                      {title}
                    </HeadlessDialog.Title>
                    {description && (
                      <p className="text-sm text-ink-secondary mt-1">{description}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close dialog"
                    className="p-1.5 rounded-lg text-ink-muted hover:text-ink-primary hover:bg-surface-secondary"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="mt-4">{children}</div>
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
      <p className="text-sm text-ink-secondary">{message}</p>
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
        <div className="fixed inset-0 bg-black/30" />
        <div className="fixed inset-0 overflow-hidden">
          <div className="absolute inset-y-0 right-0 flex max-w-full pl-10">
            <Transition.Child
              as={Fragment}
              enter="transform transition ease-out duration-200"
              enterFrom="translate-x-full"
              enterTo="translate-x-0"
              leave="transform transition ease-in duration-150"
              leaveFrom="translate-x-0"
              leaveTo="translate-x-full"
            >
              <HeadlessDialog.Panel className="w-screen max-w-xl bg-surface border-l border-line shadow-2xl flex flex-col">
                <div className="flex items-center justify-between px-6 py-4 border-b border-line">
                  <HeadlessDialog.Title className="text-base font-semibold text-ink-primary">
                    {title}
                  </HeadlessDialog.Title>
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close drawer"
                    className="p-1.5 rounded-lg text-ink-muted hover:text-ink-primary hover:bg-surface-secondary"
                  >
                    <X className="w-4 h-4" />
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

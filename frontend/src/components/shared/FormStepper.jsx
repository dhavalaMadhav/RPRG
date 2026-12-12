import { Check } from 'lucide-react';
import { clsx } from 'clsx';

/**
 * Refined Swiss/Linear numbered multi-step navigation header.
 * Fits desktop steps evenly without horizontal scrollbars and adapts compactly on small screens.
 */
export function FormStepper({
  eyebrow = 'WORKFLOW',
  steps = [],
  currentStep = 0,
  onStepSelect,
  stepUnit = 'Step',
  statusSlot = null,
}) {
  const total = steps.length;
  const activeStep = steps[currentStep] || steps[0] || {};

  return (
    <div
      className={clsx(
        'rounded-[10px] border border-[#E0E0E0] dark:border-[#242424] bg-[#FFFFFF] dark:bg-[#090909]',
        'px-4 py-3.5 sm:px-5 sm:py-4 space-y-4 transition-colors duration-[180ms] ease-swiss-out'
      )}
    >
      {/* Compact Header */}
      <div className="flex items-baseline justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[11px] font-medium tracking-[0.08em] uppercase text-[#737373] dark:text-[#909090]">
            {eyebrow}
          </p>
          <h2 className="text-[16px] sm:text-[18px] font-normal tracking-[-0.015em] text-[#181818] dark:text-[#F0F0F0] truncate">
            {activeStep.title || activeStep.label}
          </h2>
        </div>
        <div className="shrink-0 flex items-center gap-3">
          {statusSlot}
          <span className="text-[12px] font-medium tabular-nums text-[#737373] dark:text-[#909090]">
            {stepUnit} {currentStep + 1} of {total}
          </span>
        </div>
      </div>

      {/* Desktop Numbered Stepper (fits all steps evenly without horizontal scroll) */}
      <nav aria-label={`${eyebrow} steps`} className="hidden md:block">
        <ol
          className="grid items-start gap-0"
          style={{ gridTemplateColumns: `repeat(${total}, minmax(0, 1fr))` }}
        >
          {steps.map((step, idx) => {
            const isCurrent = idx === currentStep;
            const isCompleted = Boolean(step.completed) && !isCurrent;

            return (
              <li key={step.key || step.label || idx} className="relative flex flex-col items-center">
                {/* Connector lines act as the sole progress track */}
                {idx > 0 && (
                  <span
                    aria-hidden="true"
                    className={clsx(
                      'absolute top-[14px] left-0 right-1/2 h-[1.5px] z-0 transition-colors duration-[180ms] ease-swiss-out',
                      idx <= currentStep
                        ? 'bg-[#003FFF] dark:bg-[#F0F0F0]'
                        : 'bg-[#E0E0E0] dark:bg-[#303030]'
                    )}
                  />
                )}
                {idx < total - 1 && (
                  <span
                    aria-hidden="true"
                    className={clsx(
                      'absolute top-[14px] left-1/2 right-0 h-[1.5px] z-0 transition-colors duration-[180ms] ease-swiss-out',
                      idx < currentStep
                        ? 'bg-[#003FFF] dark:bg-[#F0F0F0]'
                        : 'bg-[#E0E0E0] dark:bg-[#303030]'
                    )}
                  />
                )}

                <button
                  type="button"
                  onClick={() => onStepSelect?.(idx, step)}
                  aria-current={isCurrent ? 'step' : undefined}
                  className="group relative z-10 flex flex-col items-center w-full px-1 focus:outline-none"
                >
                  <span
                    className={clsx(
                      'w-7 h-7 rounded-full flex items-center justify-center text-[12px] font-medium tabular-nums transition-all duration-[160ms] ease-swiss-out',
                      'ring-4 ring-[#FFFFFF] dark:ring-[#090909]',
                      isCurrent &&
                        'bg-[#003FFF] text-[#FFFFFF] dark:bg-[#F0F0F0] dark:text-[#090909]',
                      isCompleted &&
                        'bg-[#EAF0FF] text-[#003FFF] dark:bg-[#14291C] dark:text-[#6DDC95]',
                      !isCurrent &&
                        !isCompleted &&
                        'bg-[#F5F5F5] text-[#737373] dark:bg-[#151515] dark:text-[#909090] group-hover:text-[#181818] dark:group-hover:text-[#F0F0F0]'
                    )}
                  >
                    {isCompleted ? (
                      <Check className="w-3.5 h-3.5 stroke-[2.25]" />
                    ) : (
                      idx + 1
                    )}
                  </span>
                  <span
                    className={clsx(
                      'mt-2 text-center text-[11.5px] leading-[1.3] line-clamp-2 max-w-[116px] transition-colors duration-[150ms]',
                      isCurrent
                        ? 'font-medium text-[#181818] dark:text-[#F0F0F0]'
                        : isCompleted
                          ? 'font-normal text-[#181818] dark:text-[#F0F0F0]'
                          : 'font-normal text-[#737373] dark:text-[#909090] group-hover:text-[#181818] dark:group-hover:text-[#F0F0F0]'
                    )}
                  >
                    {step.label}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Mobile Compact Grid Stepper (no horizontal scrollbars) */}
      <nav aria-label={`${eyebrow} steps mobile`} className="grid grid-cols-4 gap-1.5 md:hidden">
        {steps.map((step, idx) => {
          const isCurrent = idx === currentStep;
          const isCompleted = Boolean(step.completed) && !isCurrent;

          return (
            <button
              key={step.key || step.label || idx}
              type="button"
              onClick={() => onStepSelect?.(idx, step)}
              aria-current={isCurrent ? 'step' : undefined}
              className={clsx(
                'flex items-center gap-1.5 px-2 py-1.5 rounded-[6px] text-left transition-colors duration-[150ms] border',
                isCurrent
                  ? 'border-[#003FFF] bg-[#EAF0FF]/60 text-[#181818] dark:border-[#F0F0F0] dark:bg-[#151515] dark:text-[#F0F0F0]'
                  : isCompleted
                    ? 'border-[#E0E0E0] bg-[#FFFFFF] text-[#181818] dark:border-[#303030] dark:bg-[#090909] dark:text-[#F0F0F0]'
                    : 'border-[#E0E0E0] bg-[#F5F5F5] text-[#737373] dark:border-[#242424] dark:bg-[#151515] dark:text-[#909090]'
              )}
            >
              <span
                className={clsx(
                  'w-5 h-5 rounded-full shrink-0 flex items-center justify-center text-[11px] font-medium tabular-nums',
                  isCurrent && 'bg-[#003FFF] text-[#FFFFFF] dark:bg-[#F0F0F0] dark:text-[#090909]',
                  isCompleted && 'bg-[#EAF0FF] text-[#003FFF] dark:bg-[#14291C] dark:text-[#6DDC95]',
                  !isCurrent && !isCompleted && 'bg-[#E0E0E0]/60 text-[#737373] dark:bg-[#242424] dark:text-[#909090]'
                )}
              >
                {isCompleted ? <Check className="w-3 h-3" /> : idx + 1}
              </span>
              <span className="text-[11px] leading-tight truncate">{step.shortLabel || step.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

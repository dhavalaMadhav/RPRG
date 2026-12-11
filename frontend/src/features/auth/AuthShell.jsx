import { useId } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import loginBgImage from '../../assets/professional-handshake.png';

export function AuthBackdropLayout({
  backTo = '/',
  backLabel = 'Back to RPRG Portal',
  maxWidthClass = 'max-w-md',
  footerText = 'Authorized Personnel Only',
  children,
}) {
  return (
    <div
      className="h-[100dvh] overflow-y-auto bg-canvas bg-cover bg-center bg-no-repeat relative flex flex-col justify-between px-5 py-4 sm:px-8 sm:py-5"
      style={{ backgroundImage: `url(${loginBgImage})` }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-white/10 dark:bg-black/55"
      />

      <div className={`relative z-10 w-full ${maxWidthClass} mx-auto shrink-0`}>
        {backTo && (
          <Link
            to={backTo}
            className="inline-flex items-center gap-2 text-[13px] font-medium text-ink-primary/80 hover:text-ink-primary transition-colors"
          >
            <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
            {backLabel}
          </Link>
        )}
      </div>

      <div
        className={`relative z-10 w-full ${maxWidthClass} mx-auto bg-white/65 dark:bg-[#18181B]/65 backdrop-blur-md border border-white/60 dark:border-white/15 shadow-[0_24px_60px_-15px_rgba(24,24,27,0.24),0_4px_18px_-4px_rgba(24,24,27,0.08)] rounded-[22px] p-6 sm:p-7 space-y-4 my-3 shrink-0`}
      >
        {children}
      </div>

      <div className="relative z-10 text-center text-[12px] text-ink-primary/75 shrink-0">
        {footerText}
      </div>
    </div>
  );
}

export function UnderlineFloatingInput({
  label,
  type = 'text',
  required = false,
  autoComplete,
  inputMode,
  maxLength,
  value,
  onChange,
  endAdornment = null,
}) {
  const inputId = useId();

  return (
    <div className="relative pt-5">
      <input
        id={inputId}
        type={type}
        required={required}
        autoComplete={autoComplete}
        inputMode={inputMode}
        maxLength={maxLength}
        value={value}
        onChange={onChange}
        placeholder=" "
        className={`login-floating-input peer w-full h-[42px] bg-transparent border-0 border-b border-line-strong rounded-none px-0 ${
          endAdornment ? 'pr-9' : 'pr-0'
        } text-[15px] text-ink-primary shadow-none focus:outline-none focus:ring-0 focus:border-accent transition-colors duration-[220ms] ease-swiss-out`}
      />
      <label
        htmlFor={inputId}
        className="login-floating-label pointer-events-none absolute left-0 select-none"
      >
        {label}
        {required && (
          <span aria-hidden="true" className="text-danger ml-0.5">
            *
          </span>
        )}
      </label>
      {endAdornment}
    </div>
  );
}

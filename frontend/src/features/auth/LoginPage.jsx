import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff } from 'lucide-react';
import { authApi } from '../../services/auth.api.js';
import { extractApiError } from '../../services/apiClient.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useTheme } from '../../context/ThemeContext.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { BrandLogo } from '../../components/shared/BrandLogo.jsx';
import { AuthBackdropLayout, UnderlineFloatingInput } from './AuthShell.jsx';

export function LoginPage() {
  const navigate = useNavigate();
  const { isAuthenticated, setUser /* , setMfaChallenge */ } = useAuth();
  const { setTheme } = useTheme();

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/dashboard', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberEmail, setRememberEmail] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await authApi.login({ email, password });
      if (rememberEmail) {
        localStorage.setItem('rprg_remember_email', email);
      } else {
        localStorage.removeItem('rprg_remember_email');
      }
      // MFA temporarily disabled — confirm session cookies persisted and enter dashboard directly
      /*
      setMfaChallenge(res);
      navigate('/mfa');
      */
      let verifiedUser = res.user;
      try {
        verifiedUser = await authApi.me();
      } catch (meErr) {
        if (!meErr?.response) {
          setError(extractApiError(meErr, 'Unable to verify session due to a network error.'));
        } else {
          setError(
            'Sign-in succeeded, but your browser did not retain the session cookie. Ensure cookies are enabled and backend CORS/proxy settings are configured.'
          );
        }
        return;
      }

      setTheme('light');
      setUser(verifiedUser);
      navigate('/dashboard', { replace: true });
    } catch (err) {
      setError(extractApiError(err, 'Unable to sign in. Check your credentials.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthBackdropLayout backTo="/" backLabel="Back to RPRG Portal">
      <div className="space-y-1.5 pb-3 border-b border-divider">
        <div className="flex items-center justify-between">
          <BrandLogo layout="horizontal" forceTheme="light" alt="RPRG Law Firm" className="h-9 w-auto" />
          <span className="text-[12px] text-ink-muted">ATFMS</span>
        </div>
        <h1 className="text-[26px] font-normal tracking-[-0.7px] text-ink-primary leading-[1.2] pt-1">
          Secure Employee Access
        </h1>
        <p className="text-[13px] text-ink-secondary leading-[1.45]">
          Sign in with your firm credentials.
          {/* Multi-factor authentication is required. */}
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3 rounded-[10px] bg-danger-bg border border-danger/30 text-[13px] text-danger"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <UnderlineFloatingInput
          label="Email Address"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <UnderlineFloatingInput
          label="Password"
          type={showPassword ? 'text' : 'password'}
          required
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          endAdornment={
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-0 top-[29px] p-1 text-ink-muted hover:text-ink-primary transition-colors rounded-[4px]"
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" strokeWidth={1.75} />
              ) : (
                <Eye className="w-4 h-4" strokeWidth={1.75} />
              )}
            </button>
          }
        />

        <div className="flex items-center justify-between text-[13px] pt-1">
          <label className="inline-flex items-center gap-2 text-ink-secondary cursor-pointer">
            <input
              type="checkbox"
              checked={rememberEmail}
              onChange={(e) => setRememberEmail(e.target.checked)}
              className="rounded border-line-strong accent-accent"
            />
            Remember email
          </label>
          <Link to="/forgot-password" className="text-accent hover:underline">
            Forgot password?
          </Link>
        </div>

        <Button type="submit" loading={loading} className="w-full !rounded-[13px]" size="lg">
          Sign In
          {/* Continue to MFA */}
        </Button>
      </form>

      <div className="pt-3 border-t border-divider flex items-center justify-between text-[12px] text-ink-muted">
        <span>RPRG Law Firm, Hyderabad</span>
        <span>Halftone Systems</span>
      </div>
    </AuthBackdropLayout>
  );
}

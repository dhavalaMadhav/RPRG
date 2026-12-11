import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, ArrowLeft } from 'lucide-react';
import { authApi } from '../../services/auth.api.js';
import { extractApiError } from '../../services/apiClient.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/FormControls.jsx';

export function LoginPage() {
  const navigate = useNavigate();
  const { isAuthenticated, setMfaChallenge } = useAuth();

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
      setMfaChallenge(res);
      navigate('/mfa');
    } catch (err) {
      setError(extractApiError(err, 'Unable to sign in. Check your credentials.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas flex flex-col justify-between p-6 sm:p-10">
      <div className="max-w-md w-full mx-auto">
        <Link
          to="/"
          className="inline-flex items-center gap-2 text-[13px] text-ink-secondary hover:text-ink-primary transition-colors"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
          Back to RPRG Portal
        </Link>
      </div>

      <div className="w-full max-w-md mx-auto bg-surface border border-line rounded-[12px] p-8 sm:p-10 space-y-6 my-8">
        <div className="space-y-3 pb-4 border-b border-divider">
          <div className="flex items-baseline justify-between">
            <span className="text-[28px] font-bold tracking-[-1.3px] text-accent leading-none">
              RPRG
            </span>
            <span className="text-[12px] text-ink-muted">ATFMS</span>
          </div>
          <h1 className="text-[28px] font-normal tracking-[-0.8px] text-ink-primary leading-[1.2] pt-2">
            Secure Employee Access
          </h1>
          <p className="text-[14px] text-ink-secondary leading-[1.5]">
            Sign in with your firm credentials. Multi-factor authentication is required.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-[6px] bg-danger-bg border border-danger/30 text-[13px] text-danger"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          <Input
            label="Email Address"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@rprglaw.in"
          />

          <div className="relative">
            <Input
              label="Password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3.5 top-[39px] text-ink-muted hover:text-ink-primary transition-colors"
            >
              {showPassword ? (
                <EyeOff className="w-4 h-4" strokeWidth={1.75} />
              ) : (
                <Eye className="w-4 h-4" strokeWidth={1.75} />
              )}
            </button>
          </div>

          <div className="flex items-center justify-between text-[13px]">
            <label className="inline-flex items-center gap-2 text-ink-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={rememberEmail}
                onChange={(e) => setRememberEmail(e.target.checked)}
                className="rounded border-line-strong"
              />
              Remember email
            </label>
            <Link to="/forgot-password" className="text-accent hover:underline">
              Forgot password?
            </Link>
          </div>

          <Button type="submit" loading={loading} className="w-full" size="lg">
            Continue to MFA
          </Button>
        </form>

        <div className="pt-4 border-t border-divider flex items-center justify-between text-[12px] text-ink-muted">
          <span>RPRG Law Firm, Hyderabad</span>
          <span>Halftone Systems</span>
        </div>
      </div>

      <div className="text-center text-[12px] text-ink-muted">
        Authorized Personnel Only
      </div>
    </div>
  );
}

import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Lock } from 'lucide-react';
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
    <div className="min-h-screen bg-canvas flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md bg-surface border border-line rounded-2xl shadow-sm p-8 space-y-6">
        <div className="space-y-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-ink-primary text-surface flex items-center justify-center font-bold text-base">
              R
            </div>
            <div>
              <p className="text-base font-semibold text-ink-primary leading-tight">RPRG Portal</p>
              <p className="text-xs text-ink-muted">ATFMS — RPRG Law Firm, Hyderabad</p>
            </div>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary pt-3">
            Secure Employee Access
          </h1>
          <p className="text-sm text-ink-secondary">
            Sign in with your firm credentials. Multi-factor authentication is mandatory.
          </p>
        </div>

        {error && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-danger/30 text-xs text-danger">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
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
              className="absolute right-3 top-[31px] text-ink-muted hover:text-ink-primary"
            >
              {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>

          <div className="flex items-center justify-between text-xs">
            <label className="inline-flex items-center gap-2 text-ink-secondary cursor-pointer">
              <input
                type="checkbox"
                checked={rememberEmail}
                onChange={(e) => setRememberEmail(e.target.checked)}
                className="rounded border-line-strong"
              />
              Remember email
            </label>
            <Link to="/forgot-password" className="text-accent hover:underline font-medium">
              Forgot password?
            </Link>
          </div>

          <Button type="submit" loading={loading} className="w-full" size="lg">
            <Lock className="w-4 h-4" />
            Continue to MFA
          </Button>
        </form>

        <div className="pt-4 border-t border-line text-center text-[11px] text-ink-muted">
          Internal enterprise system · Developed by Halftone Systems (HTS)
        </div>
      </div>
    </div>
  );
}

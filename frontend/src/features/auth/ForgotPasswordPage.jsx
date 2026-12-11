import { useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { authApi } from '../../services/auth.api.js';
import { extractApiError } from '../../services/apiClient.js';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/FormControls.jsx';
import { BrandLogo } from '../../components/shared/BrandLogo.jsx';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const res = await authApi.forgotPassword(email);
      setMessage(res.message);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-light-scope min-h-screen bg-canvas flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-surface border border-line rounded-[12px] p-8 space-y-5">
        <div className="pb-3 border-b border-divider">
          <BrandLogo layout="horizontal" forceTheme="light" alt="RPRG Law Firm" className="h-9 w-auto" />
          <h1 className="text-[26px] font-normal tracking-[-0.7px] text-ink-primary mt-2">
            Password Recovery
          </h1>
        </div>
        <p className="text-[14px] text-ink-secondary">
          Enter your registered firm email address to receive a single-use password reset link.
        </p>

        {message ? (
          <div className="p-4 rounded-[8px] bg-surface-secondary border border-line text-[14px] text-ink-primary">
            {message}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <p className="text-[13px] text-danger">{error}</p>}
            <Input
              label="Email Address"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <Button type="submit" loading={loading} className="w-full" size="lg">
              Request Reset Instructions
            </Button>
          </form>
        )}

        <div className="text-center pt-2 border-t border-divider">
          <Link to="/login" className="text-[13px] text-accent hover:underline">
            Back to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [token, setToken] = useState(params.get('token') || '');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (newPassword !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setLoading(true);
    setError('');
    try {
      await authApi.resetPassword({ token, newPassword });
      navigate('/login');
    } catch (err) {
      setError(extractApiError(err, 'Unable to reset password.'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-light-scope min-h-screen bg-canvas flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-surface border border-line rounded-[12px] p-8 space-y-5">
        <div className="pb-3 border-b border-divider">
          <BrandLogo layout="horizontal" forceTheme="light" alt="RPRG Law Firm" className="h-9 w-auto" />
          <h1 className="text-[26px] font-normal tracking-[-0.7px] text-ink-primary mt-2">
            Set New Password
          </h1>
        </div>
        <p className="text-[13px] text-ink-secondary">
          Minimum 10 characters with uppercase, lowercase, number, and special character.
        </p>

        {error && (
          <div className="p-3.5 rounded-[6px] bg-danger-bg border border-danger/30 text-[13px] text-danger">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            label="Reset Token"
            required
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
          <Input
            label="New Password"
            type="password"
            required
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
          />
          <Input
            label="Confirm New Password"
            type="password"
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
          <Button type="submit" loading={loading} className="w-full" size="lg">
            Reset Password
          </Button>
        </form>
      </div>
    </div>
  );
}

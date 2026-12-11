import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, KeyRound } from 'lucide-react';
import { authApi } from '../../services/auth.api.js';
import { extractApiError } from '../../services/apiClient.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input } from '../../components/ui/FormControls.jsx';

export function MfaPage() {
  const navigate = useNavigate();
  const { isAuthenticated, mfaChallenge, setMfaChallenge, setUser } = useAuth();

  const [setupData, setSetupData] = useState(null);
  const [code, setCode] = useState('');
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newRecoveryCodes, setNewRecoveryCodes] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isAuthenticated && !newRecoveryCodes) {
      navigate('/dashboard', { replace: true });
      return;
    }
    if (!mfaChallenge?.mfaChallengeToken) {
      navigate('/login', { replace: true });
      return;
    }
    if (mfaChallenge.mfaEnrollmentRequired && !setupData) {
      authApi
        .setupMfa(mfaChallenge.mfaChallengeToken)
        .then(setSetupData)
        .catch((err) => setError(extractApiError(err, 'Unable to initialize MFA setup.')));
    }
  }, [isAuthenticated, mfaChallenge, navigate, setupData, newRecoveryCodes]);

  const handleVerify = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = recoveryMode
        ? await authApi.verifyRecovery({
            mfaChallengeToken: mfaChallenge.mfaChallengeToken,
            recoveryCode: recoveryCode.trim(),
          })
        : await authApi.verifyMfa({
            mfaChallengeToken: mfaChallenge.mfaChallengeToken,
            code: code.trim(),
          });

      if (res.recoveryCodes && res.recoveryCodes.length > 0) {
        setNewRecoveryCodes(res.recoveryCodes);
        setUser(res.user);
      } else {
        setUser(res.user);
        setMfaChallenge(null);
        navigate('/dashboard', { replace: true });
      }
    } catch (err) {
      setError(extractApiError(err, 'Invalid verification code.'));
    } finally {
      setLoading(false);
    }
  };

  if (newRecoveryCodes) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
        <div className="w-full max-w-lg bg-surface border border-line rounded-2xl p-8 space-y-5">
          <h1 className="text-xl font-semibold text-ink-primary">Save Your MFA Recovery Codes</h1>
          <p className="text-sm text-ink-secondary">
            Store these single-use recovery codes securely. You will need them if you lose access
            to your authenticator app. They will not be shown again.
          </p>
          <div className="grid grid-cols-2 gap-2 p-4 rounded-xl bg-surface-secondary border border-line font-mono text-sm">
            {newRecoveryCodes.map((c) => (
              <div key={c} className="text-center py-1 bg-surface rounded border border-line">
                {c}
              </div>
            ))}
          </div>
          <Button
            className="w-full"
            onClick={() => {
              setMfaChallenge(null);
              navigate('/dashboard', { replace: true });
            }}
          >
            I Have Saved My Recovery Codes — Enter Portal
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-surface border border-line rounded-2xl p-8 space-y-6">
        <div className="space-y-1.5">
          <div className="w-10 h-10 rounded-xl bg-accent/10 text-accent flex items-center justify-center mb-2">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h1 className="text-2xl font-semibold text-ink-primary">
            {mfaChallenge?.mfaEnrollmentRequired
              ? 'Enroll Multi-Factor Authentication'
              : 'Two-Factor Verification'}
          </h1>
          <p className="text-sm text-ink-secondary">
            {mfaChallenge?.user?.email} ({mfaChallenge?.user?.role})
          </p>
        </div>

        {setupData && (
          <div className="p-4 rounded-xl bg-surface-secondary border border-line space-y-3 text-center">
            <p className="text-xs text-ink-secondary">
              Scan this QR code with Google Authenticator, Microsoft Authenticator, or Authy:
            </p>
            <img
              src={setupData.qrDataUrl}
              alt="MFA TOTP QR Code"
              className="mx-auto rounded-lg border border-line bg-white p-2"
            />
            <div className="text-xs text-ink-muted">
              Manual setup key:{' '}
              <code className="px-1.5 py-0.5 rounded bg-surface border border-line font-mono text-ink-primary select-all">
                {setupData.manualKey}
              </code>
            </div>
          </div>
        )}

        {error && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 dark:bg-red-950/30 border border-danger/30 text-xs text-danger">
            {error}
          </div>
        )}

        <form onSubmit={handleVerify} className="space-y-4">
          {recoveryMode ? (
            <Input
              label="Single-Use Recovery Code"
              required
              value={recoveryCode}
              onChange={(e) => setRecoveryCode(e.target.value)}
              placeholder="XXXXX-XXXXX"
            />
          ) : (
            <Input
              label="6-Digit Authenticator Code"
              required
              inputMode="numeric"
              maxLength={8}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="000000"
            />
          )}

          <Button type="submit" loading={loading} className="w-full" size="lg">
            Verify &amp; Sign In
          </Button>
        </form>

        {!mfaChallenge?.mfaEnrollmentRequired && (
          <div className="text-center">
            <button
              type="button"
              onClick={() => {
                setRecoveryMode((v) => !v);
                setError('');
              }}
              className="inline-flex items-center gap-1.5 text-xs text-accent hover:underline"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {recoveryMode ? 'Use authenticator 6-digit code instead' : 'Use a single-use recovery code'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck, KeyRound, ArrowLeft } from 'lucide-react';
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

      // Confirm session cookies persisted before navigating so blocked cookies don't flash /dashboard
      let verifiedUser = res.user;
      try {
        verifiedUser = await authApi.me();
      } catch {
        setError(
          'Verification succeeded, but your browser did not retain the session cookie. Ensure third-party cookies are enabled or access the portal through its primary HTTPS URL.'
        );
        return;
      }

      if (res.recoveryCodes && res.recoveryCodes.length > 0) {
        setNewRecoveryCodes(res.recoveryCodes);
        setUser(verifiedUser);
      } else {
        setUser(verifiedUser);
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
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <div className="w-full max-w-lg bg-surface border border-line rounded-[12px] p-8 space-y-5">
          <div className="pb-3 border-b border-divider">
            <span className="text-[22px] font-bold tracking-[-1px] text-accent">RPRG</span>
            <h1 className="text-[24px] font-normal tracking-[-0.5px] text-ink-primary mt-2">
              Save Your MFA Recovery Codes
            </h1>
          </div>
          <p className="text-[14px] text-ink-secondary leading-[1.5]">
            Store these single-use recovery codes securely. You will need them if you lose access
            to your authenticator app. They will not be shown again.
          </p>
          <div className="grid grid-cols-2 gap-2.5 p-4 rounded-[8px] bg-surface-secondary border border-line font-mono text-[14px]">
            {newRecoveryCodes.map((c) => (
              <div key={c} className="text-center py-1.5 bg-surface rounded-[4px] border border-line">
                {c}
              </div>
            ))}
          </div>
          <Button
            className="w-full"
            size="lg"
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
    <div className="min-h-screen bg-canvas flex flex-col justify-center items-center p-6">
      <div className="w-full max-w-md space-y-4">
        <Link
          to="/login"
          className="inline-flex items-center gap-2 text-[13px] text-ink-secondary hover:text-ink-primary"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={1.75} />
          Back to Sign In
        </Link>

        <div className="bg-surface border border-line rounded-[12px] p-8 space-y-6">
          <div className="space-y-2 pb-4 border-b border-divider">
            <div className="flex items-center justify-between">
              <span className="text-[24px] font-bold tracking-[-1px] text-accent leading-none">
                RPRG
              </span>
              <ShieldCheck className="w-5 h-5 text-accent" strokeWidth={1.75} />
            </div>
            <h1 className="text-[26px] font-normal tracking-[-0.7px] text-ink-primary leading-[1.2] pt-2">
              {mfaChallenge?.mfaEnrollmentRequired
                ? 'Enroll Multi-Factor Authentication'
                : 'Two-Factor Verification'}
            </h1>
            <p className="text-[14px] text-ink-secondary">
              {mfaChallenge?.user?.email} ({mfaChallenge?.user?.role})
            </p>
          </div>

          {setupData && (
            <div className="p-4 rounded-[8px] bg-surface-secondary border border-line space-y-3 text-center">
              <p className="text-[13px] text-ink-secondary">
                Scan this QR code with Google Authenticator, Microsoft Authenticator, or Authy:
              </p>
              <img
                src={setupData.qrDataUrl}
                alt="MFA TOTP QR Code"
                className="mx-auto rounded-[6px] border border-line bg-white p-2"
              />
              <div className="text-[13px] text-ink-muted">
                Manual setup key:{' '}
                <code className="px-2 py-0.5 rounded-[4px] bg-surface border border-line font-mono text-ink-primary select-all">
                  {setupData.manualKey}
                </code>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-[6px] bg-danger-bg border border-danger/30 text-[13px] text-danger"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleVerify} className="space-y-5">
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
            <div className="text-center pt-2 border-t border-divider">
              <button
                type="button"
                onClick={() => {
                  setRecoveryMode((v) => !v);
                  setError('');
                }}
                className="inline-flex items-center gap-1.5 text-[13px] text-accent hover:underline"
              >
                <KeyRound className="w-3.5 h-3.5" strokeWidth={1.75} />
                {recoveryMode
                  ? 'Use authenticator 6-digit code instead'
                  : 'Use a single-use recovery code'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

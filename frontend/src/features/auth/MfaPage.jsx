import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, KeyRound } from 'lucide-react';
import { authApi } from '../../services/auth.api.js';
import { extractApiError } from '../../services/apiClient.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useTheme } from '../../context/ThemeContext.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { BrandLogo } from '../../components/shared/BrandLogo.jsx';
import { AuthBackdropLayout, UnderlineFloatingInput } from './AuthShell.jsx';
import { formatRole } from '../../utils/format.js';

export function MfaPage() {
  const navigate = useNavigate();
  const { isAuthenticated, mfaChallenge, setMfaChallenge, setUser } = useAuth();
  const { setTheme } = useTheme();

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
      } catch (meErr) {
        if (!meErr?.response) {
          setError(extractApiError(meErr, 'Unable to verify session due to a network error.'));
        } else {
          setError(
            'Verification succeeded, but your browser did not retain the session cookie. Ensure cookies are enabled or access the portal through its primary HTTPS URL.'
          );
        }
        return;
      }

      if (res.recoveryCodes && res.recoveryCodes.length > 0) {
        setNewRecoveryCodes(res.recoveryCodes);
        setUser(verifiedUser);
      } else {
        setTheme('light');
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
      <AuthBackdropLayout backTo={null} maxWidthClass="max-w-lg">
        <div className="pb-3 border-b border-divider">
          <BrandLogo layout="horizontal" forceTheme="light" alt="RPRG Law Firm" className="h-9 w-auto" />
          <h1 className="text-[24px] font-normal tracking-[-0.5px] text-ink-primary mt-1.5">
            Save Your MFA Recovery Codes
          </h1>
        </div>
        <p className="text-[13px] text-ink-secondary leading-[1.5]">
          Store these single-use recovery codes securely. You will need them if you lose access
          to your authenticator app. They will not be shown again.
        </p>
        <div className="grid grid-cols-2 gap-2.5 p-4 rounded-[12px] bg-white/60 border border-line/70 font-mono text-[14px]">
          {newRecoveryCodes.map((c) => (
            <div key={c} className="text-center py-1.5 bg-surface rounded-[6px] border border-line">
              {c}
            </div>
          ))}
        </div>
        <Button
          className="w-full !rounded-[13px]"
          size="lg"
          onClick={() => {
            setTheme('light');
            setMfaChallenge(null);
            navigate('/dashboard', { replace: true });
          }}
        >
          I Have Saved My Recovery Codes — Enter Portal
        </Button>
      </AuthBackdropLayout>
    );
  }

  return (
    <AuthBackdropLayout backTo="/login" backLabel="Back to Sign In">
      <div className="space-y-1.5 pb-3 border-b border-divider">
        <div className="flex items-center justify-between">
          <BrandLogo layout="horizontal" forceTheme="light" alt="RPRG Law Firm" className="h-9 w-auto" />
          <ShieldCheck className="w-5 h-5 text-accent" strokeWidth={1.75} />
        </div>
        <h1 className="text-[25px] font-normal tracking-[-0.7px] text-ink-primary leading-[1.2] pt-1">
          {mfaChallenge?.mfaEnrollmentRequired
            ? 'Enroll Multi-Factor Authentication'
            : 'Two-Factor Verification'}
        </h1>
        <p className="text-[13px] text-ink-secondary">
          {mfaChallenge?.user?.email} ({formatRole(mfaChallenge?.user?.role)})
        </p>
      </div>

      {setupData && (
        <div className="p-3.5 rounded-[14px] bg-white/55 border border-line/70 space-y-2.5 text-center">
          <p className="text-[13px] text-ink-secondary leading-[1.4]">
            Scan this QR code with Google Authenticator, Microsoft Authenticator, or Authy:
          </p>
          <img
            src={setupData.qrDataUrl}
            alt="MFA TOTP QR Code"
            className="mx-auto w-36 h-36 sm:w-40 sm:h-40 rounded-[10px] border border-line bg-white p-2"
          />
          <div className="text-[12px] text-ink-muted">
            Manual setup key:{' '}
            <code className="px-2 py-0.5 rounded-[4px] bg-white/80 border border-line font-mono text-ink-primary select-all">
              {setupData.manualKey}
            </code>
          </div>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="p-3 rounded-[10px] bg-danger-bg border border-danger/30 text-[13px] text-danger"
        >
          {error}
        </div>
      )}

      <form onSubmit={handleVerify} className="space-y-4">
        {recoveryMode ? (
          <UnderlineFloatingInput
            label="Single-Use Recovery Code"
            required
            value={recoveryCode}
            onChange={(e) => setRecoveryCode(e.target.value)}
          />
        ) : (
          <UnderlineFloatingInput
            label="6-Digit Authenticator Code"
            required
            inputMode="numeric"
            maxLength={8}
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        )}

        <Button type="submit" loading={loading} className="w-full !rounded-[13px]" size="lg">
          Verify &amp; Sign In
        </Button>
      </form>

      {!mfaChallenge?.mfaEnrollmentRequired && (
        <div className="text-center pt-3 border-t border-divider">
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
              : 'Lost access to authenticator? Use recovery code'}
          </button>
        </div>
      )}
    </AuthBackdropLayout>
  );
}

import { useState, useEffect } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { settingsApi } from '../../services/masters.api.js';
import { authApi } from '../../services/auth.api.js';
import { extractApiError } from '../../services/apiClient.js';
import { useTheme } from '../../context/ThemeContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { PageHeader } from '../../components/shared/PageHeader.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input, Select } from '../../components/ui/FormControls.jsx';
import { ValidationFeedback } from '../../components/ui/ValidationFeedback.jsx';
import { formatDate, formatRole } from '../../utils/format.js';
import { validateIndianMobile } from '../../utils/indianValidators.js';

export function SettingsPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { theme, setTheme } = useTheme();
  const { refreshUser } = useAuth();

  const sub = location.pathname.split('/')[2] || 'profile';

  const { data: profile } = useQuery({ queryKey: ['settings-profile'], queryFn: settingsApi.getProfile });
  const { data: prefs } = useQuery({ queryKey: ['settings-prefs'], queryFn: settingsApi.getPreferences });
  const { data: sessions = [], refetch: refetchSessions } = useQuery({
    queryKey: ['my-sessions'],
    queryFn: authApi.sessions,
    enabled: sub === 'security',
  });

  const [fullName, setFullName] = useState('');
  const [mobile, setMobile] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  // MFA temporarily disabled:
  // const [recoveryCodes, setRecoveryCodes] = useState(null);
  const [dateFormat, setDateFormat] = useState('DD MMM YYYY');
  const [defaultReportLanguage, setDefaultReportLanguage] = useState('en');
  const [recordsPerPage, setRecordsPerPage] = useState(20);

  useEffect(() => {
    if (profile) {
      setFullName(profile.fullName || '');
      setMobile(profile.mobile || '');
    }
  }, [profile]);

  useEffect(() => {
    if (prefs) {
      setDateFormat(prefs.dateFormat || 'DD MMM YYYY');
      setDefaultReportLanguage(prefs.defaultReportLanguage || 'en');
      setRecordsPerPage(prefs.recordsPerPage || 20);
    }
  }, [prefs]);

  const mobileValidation = validateIndianMobile(mobile);

  const profileMut = useMutation({
    mutationFn: () =>
      settingsApi.updateProfile({
        fullName,
        mobile: mobileValidation.normalized || mobile,
      }),
    onSuccess: () => {
      toast.success('Profile updated.');
      refreshUser();
      queryClient.invalidateQueries({ queryKey: ['settings-profile'] });
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  const passMut = useMutation({
    mutationFn: () => authApi.changePassword({ currentPassword, newPassword }),
    onSuccess: () => {
      toast.success('Password changed. Other active sessions were signed out.');
      setCurrentPassword('');
      setNewPassword('');
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  const prefsMut = useMutation({
    mutationFn: () =>
      settingsApi.updatePreferences({
        theme,
        dateFormat,
        defaultReportLanguage,
        recordsPerPage: Number(recordsPerPage),
      }),
    onSuccess: () => {
      toast.success('Preferences saved.');
      queryClient.invalidateQueries({ queryKey: ['settings-prefs'] });
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  const tabs = [
    { to: '/settings/profile', key: 'profile', label: 'Profile' },
    { to: '/settings/security', key: 'security', label: 'Security' },
    { to: '/settings/appearance', key: 'appearance', label: 'Appearance' },
    { to: '/settings/preferences', key: 'preferences', label: 'Preferences & Info' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        subtitle="Manage your profile, security credentials, theme, and workspace preferences."
        breadcrumbs={[{ label: 'Overview', to: '/dashboard' }, { label: 'Settings' }]}
      />

      <div className="flex gap-2 border-b border-line overflow-x-auto">
        {tabs.map((t) => (
          <NavLink
            key={t.key}
            to={t.to}
            className={({ isActive }) =>
              `px-4 py-2.5 text-xs font-medium border-b-2 whitespace-nowrap transition-colors duration-[150ms] ${
                isActive || (sub === 'profile' && t.key === 'profile' && location.pathname === '/settings')
                  ? 'border-accent text-accent dark:border-primary-btn dark:text-ink-primary'
                  : 'border-transparent text-ink-secondary hover:text-ink-primary'
              }`
            }
          >
            {t.label}
          </NavLink>
        ))}
      </div>

      {sub === 'profile' && (
        <div className="bg-surface border border-line rounded-xl p-6 max-w-xl space-y-4">
          <Input label="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <Input label="Email Address" disabled value={profile?.email || ''} />
          <div>
            <Input
              label="Mobile Number"
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              onBlur={() => {
                if (mobile && mobileValidation.valid && mobileValidation.normalized) {
                  setMobile(mobileValidation.normalized);
                }
              }}
              placeholder="10-digit mobile or +91 format"
              className={mobileValidation.severity === 'error' ? 'border-danger focus:border-danger tabular-nums' : 'tabular-nums'}
            />
            <ValidationFeedback
              severity={mobileValidation.severity}
              message={mobileValidation.message}
            />
          </div>
          <Input label="Assigned Role" disabled value={formatRole(profile?.role)} />
          <Button
            loading={profileMut.isPending}
            onClick={() => {
              if (mobile && !mobileValidation.valid) {
                toast.error(mobileValidation.message);
                return;
              }
              profileMut.mutate();
            }}
          >
            Save Profile
          </Button>
        </div>
      )}

      {sub === 'security' && (
        <div className="space-y-6 max-w-2xl">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              passMut.mutate();
            }}
            className="bg-surface border border-line rounded-xl p-6 space-y-4"
          >
            <h3 className="text-base font-semibold">Change Password</h3>
            <Input
              label="Current Password"
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
            <Input
              label="New Password"
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <Button type="submit" loading={passMut.isPending}>Update Password</Button>
          </form>

          {/* MFA recovery codes temporarily disabled:
          <div className="bg-surface border border-line rounded-xl p-6 space-y-3">
            <h3 className="text-base font-semibold">MFA Recovery Codes</h3>
            <p className="text-xs text-ink-secondary">
              Regenerate 8 single-use recovery codes (invalidates previous unused codes).
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                const res = await authApi.regenerateRecoveryCodes();
                setRecoveryCodes(res.recoveryCodes);
                toast.success('New recovery codes generated.');
              }}
            >
              Regenerate Recovery Codes
            </Button>
            {recoveryCodes && (
              <div className="grid grid-cols-2 gap-2 p-3 rounded-lg bg-surface-secondary border border-line font-mono text-xs">
                {recoveryCodes.map((c) => <div key={c}>{c}</div>)}
              </div>
            )}
          </div>
          */}

          <div className="bg-surface border border-line rounded-xl p-6 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Active Sessions</h3>
              <Button
                variant="danger"
                size="sm"
                onClick={async () => {
                  await authApi.logoutAll();
                  navigate('/login');
                }}
              >
                Logout All Devices
              </Button>
            </div>
            <div className="divide-y divide-line text-xs">
              {sessions.map((s) => (
                <div key={s.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-medium text-ink-primary">
                      {s.isCurrent ? 'Current Session' : 'Session'} · {s.ipAddress || 'Local'}
                    </p>
                    <p className="text-ink-muted truncate max-w-md">{s.userAgent}</p>
                    <p className="text-ink-muted">Started {formatDate(s.createdAt, { includeTime: true })}</p>
                  </div>
                  {!s.isCurrent && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        await authApi.revokeSession(s.id);
                        refetchSessions();
                      }}
                    >
                      Revoke
                    </Button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {sub === 'appearance' && (
        <div className="bg-surface border border-line rounded-xl p-6 max-w-xl space-y-4">
          <h3 className="text-base font-semibold">Theme Preference</h3>
          <div className="grid grid-cols-3 gap-3">
            {[
              { id: 'light', label: 'Light' },
              { id: 'dark', label: 'Dark' },
              { id: 'system', label: 'System' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTheme(opt.id)}
                className={`p-3 rounded-xl border text-sm font-medium transition-colors duration-[150ms] ${
                  theme === opt.id
                    ? 'border-accent bg-accent/10 text-accent dark:border-primary-btn dark:bg-surface-selected dark:text-ink-primary'
                    : 'border-line bg-surface-secondary text-ink-secondary hover:text-ink-primary hover:bg-surface-hover'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {sub === 'preferences' && (
        <div className="space-y-6 max-w-xl">
          <div className="bg-surface border border-line rounded-xl p-6 space-y-4">
            <Select
              label="Date Format"
              value={dateFormat}
              onChange={(e) => setDateFormat(e.target.value)}
              options={[
                { value: 'DD MMM YYYY', label: 'DD MMM YYYY (e.g. 10 Dec 2026)' },
                { value: 'DD/MM/YYYY', label: 'DD/MM/YYYY' },
                { value: 'YYYY-MM-DD', label: 'YYYY-MM-DD' },
              ]}
            />
            <Select
              label="Default Report Language"
              value={defaultReportLanguage}
              onChange={(e) => setDefaultReportLanguage(e.target.value)}
              options={[
                { value: 'en', label: 'English' },
                { value: 'te', label: 'Telugu' },
                { value: 'hi', label: 'Hindi' },
              ]}
            />
            <Select
              label="Records Per Page"
              value={String(recordsPerPage)}
              onChange={(e) => setRecordsPerPage(Number(e.target.value))}
              options={[
                { value: '10', label: '10' },
                { value: '20', label: '20' },
                { value: '50', label: '50' },
              ]}
            />
            <Button loading={prefsMut.isPending} onClick={() => prefsMut.mutate()}>
              Save Preferences
            </Button>
          </div>

          <div className="bg-surface border border-line rounded-xl p-6 space-y-1.5 text-sm">
            <h3 className="text-base font-semibold">Application Information</h3>
            <p><strong>Portal:</strong> {prefs?.appInfo?.portalName || 'RPRG Portal'}</p>
            <p><strong>Full Name:</strong> {prefs?.appInfo?.fullName || 'ATFMS — Asset-Backed Transaction Finance Management System'}</p>
            <p><strong>Version:</strong> {prefs?.appInfo?.version || '1.0.0'}</p>
            <p><strong>Client:</strong> {prefs?.appInfo?.client || 'RPRG Law Firm, Hyderabad'}</p>
            <p><strong>Developed by:</strong> {prefs?.appInfo?.developer || 'Halftone Systems (HTS)'}</p>
          </div>
        </div>
      )}
    </div>
  );
}

export function HelpPage() {
  const { data: prefs } = useQuery({ queryKey: ['settings-prefs'], queryFn: settingsApi.getPreferences });

  const topics = [
    {
      title: 'Registering Properties & Duplicate Checks',
      body: 'Properties are independent master records (RPRG/PD/YYYY/NNNN). One property can be linked to multiple loan proposals. Before finalizing a new registration, the portal checks survey numbers, villages, owners, and mobile numbers and asks you to confirm.',
    },
    {
      title: 'Creating Loan Proposals & Linking Properties',
      body: 'Loan proposals (RPRG/LP/YYYY/NNNN) follow the two-page RPRG form guide. Link existing master properties in Step 6 without duplicating property records. Updating a property automatically reflects in all linked proposals.',
    },
    {
      title: 'Four-State Information Model',
      body: 'Always distinguish Yes, No, Not provided, and Pending. Never record unknown values as "No" or ₹0.',
    },
    {
      title: 'Protecting Sensitive KYC Data',
      body: 'PAN numbers are encrypted with AES-256-GCM and masked by default. Authorized reveals require recent MFA verification and a documented reason, and every access is written to the append-only audit log.',
    },
    {
      title: 'Uploading Media & Malware Scanning',
      body: 'Each property supports up to 50 images and 10 videos (max 500 MB per video, resumable upload). Files remain unavailable for download until background magic-byte validation and ClamAV malware scanning mark them CLEAN.',
    },
    {
      title: 'Generating Immutable Report Snapshots',
      body: 'PDF and Word reports freeze the record data at issuance time so historical reports retain the exact recorded valuations and details even if the underlying record is later edited.',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Help & Support"
        subtitle="Operational guidance for RPRG Portal — ATFMS."
        breadcrumbs={[{ label: 'Overview', to: '/dashboard' }, { label: 'Help & Support' }]}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {topics.map((t) => (
          <div key={t.title} className="bg-surface border border-line rounded-xl p-5 space-y-2">
            <h2 className="text-base font-semibold text-ink-primary">{t.title}</h2>
            <p className="text-sm text-ink-secondary">{t.body}</p>
          </div>
        ))}
      </div>

      <div className="bg-surface border border-line rounded-xl p-5 text-sm space-y-1">
        <h3 className="font-semibold">Internal Support Contact</h3>
        <p className="text-ink-secondary">
          {prefs?.appInfo?.supportEmail || prefs?.appInfo?.supportPhone
            ? `Email: ${prefs?.appInfo?.supportEmail || '—'} · Phone: ${prefs?.appInfo?.supportPhone || '—'}`
            : 'Support contact details are configurable via environment variables (SUPPORT_EMAIL / SUPPORT_PHONE). Contact your Super Administrator for assistance.'}
        </p>
      </div>
    </div>
  );
}

export function ForbiddenPage() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center text-center p-6 space-y-3">
      <p className="text-5xl font-semibold text-ink-muted tabular-nums">403</p>
      <h1 className="text-2xl font-semibold text-ink-primary">Access Restricted</h1>
      <p className="text-sm text-ink-secondary max-w-md">
        Your assigned role does not have permission to access this area. Contact an RPRG Super
        Administrator if you require access.
      </p>
      <Link to="/dashboard">
        <Button variant="secondary">Return to Overview</Button>
      </Link>
    </div>
  );
}

export function NotFoundPage() {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center text-center p-6 space-y-3">
      <p className="text-5xl font-semibold text-ink-muted tabular-nums">404</p>
      <h1 className="text-2xl font-semibold text-ink-primary">Page Not Found</h1>
      <p className="text-sm text-ink-secondary max-w-md">
        The requested page or record path does not exist.
      </p>
      <Link to="/dashboard">
        <Button variant="secondary">Return to Overview</Button>
      </Link>
    </div>
  );
}

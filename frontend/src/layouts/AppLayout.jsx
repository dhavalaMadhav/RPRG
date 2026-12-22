import { useState, useEffect } from 'react';
import { Link, NavLink, Outlet, useNavigate, useLocation } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  LayoutDashboard,
  FileText,
  Building2,
  Search,
  FileBarChart,
  Database,
  Users,
  ShieldCheck,
  Archive,
  Settings,
  HelpCircle,
  Mic,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  Bell,
  Menu,
  X,
  Sun,
  Moon,
} from 'lucide-react';
import { clsx } from 'clsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { PERMISSIONS } from '../constants/index.js';
import { settingsApi, searchApi } from '../services/masters.api.js';
import { BrandLogo } from '../components/shared/BrandLogo.jsx';
import { Dialog } from '../components/ui/Dialog.jsx';
import { formatDate, formatRole } from '../utils/format.js';

export function AppLayout() {
  const { user, hasPermission, hasAnyPermission, logout } = useAuth();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();

  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [cmdQuery, setCmdQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications'],
    queryFn: settingsApi.notifications,
    enabled: Boolean(user),
  });

  const markReadMut = useMutation({
    mutationFn: settingsApi.markRead,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  const { data: cmdResults, isFetching: cmdLoading } = useQuery({
    queryKey: ['cmd-search', cmdQuery],
    queryFn: () => searchApi.search({ query: cmdQuery, limit: 8 }),
    enabled: cmdOpen && cmdQuery.trim().length >= 2,
  });

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const navGroups = [
    {
      title: 'Workspace',
      items: [
        { to: '/dashboard', label: 'Overview', icon: LayoutDashboard, visible: true },
        {
          to: '/proposals',
          label: 'Loan Proposals',
          icon: FileText,
          visible: hasPermission(PERMISSIONS.PROPOSALS_READ),
        },
        {
          to: '/properties',
          label: 'Properties',
          icon: Building2,
          visible: hasPermission(PERMISSIONS.PROPERTIES_READ),
        },
        {
          to: '/search',
          label: 'Global Search',
          icon: Search,
          visible: hasAnyPermission([PERMISSIONS.PROPOSALS_READ, PERMISSIONS.PROPERTIES_READ]),
        },
        {
          to: '/reports',
          label: 'Reports',
          icon: FileBarChart,
          visible: hasPermission(PERMISSIONS.REPORTS_READ),
        },
        {
          to: '/voice',
          label: 'Voice Module',
          icon: Mic,
          visible: hasAnyPermission([PERMISSIONS.PROPOSALS_READ, PERMISSIONS.PROPERTIES_READ]),
        },
      ],
    },
    {
      title: 'Administration',
      items: [
        {
          to: '/master-data',
          label: 'Master Data',
          icon: Database,
          visible: hasPermission(PERMISSIONS.MASTERS_READ),
        },
        {
          to: '/users',
          label: 'User Management',
          icon: Users,
          visible: hasPermission(PERMISSIONS.USERS_READ),
        },
        {
          to: '/audit-logs',
          label: 'Audit Logs',
          icon: ShieldCheck,
          visible: hasPermission(PERMISSIONS.AUDIT_READ),
        },
        {
          to: '/archived',
          label: 'Archived Records',
          icon: Archive,
          visible: hasAnyPermission([PERMISSIONS.PROPOSALS_RESTORE, PERMISSIONS.PROPERTIES_RESTORE]),
        },
      ],
    },
    {
      title: 'Preferences',
      items: [
        { to: '/settings', label: 'Settings', icon: Settings, visible: true },
        { to: '/help', label: 'Help & Support', icon: HelpCircle, visible: true },
      ],
    },
  ];

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const SidebarContent = ({ isMobile = false }) => (
    <div className="flex flex-col h-full bg-sidebar border-r border-line dark:border-white/[0.02] transition-colors duration-[180ms] ease-swiss-out">
      <div
        className={clsx(
          'h-14 flex items-center justify-between border-b border-line dark:border-white/[0.03] shrink-0',
          collapsed && !isMobile ? 'px-2' : 'px-4'
        )}
      >
        <Link to="/dashboard" className="flex items-center min-w-0">
          <BrandLogo
            layout={collapsed && !isMobile ? 'icon' : 'horizontal'}
            alt="RPRG Law Firm"
            className={collapsed && !isMobile ? 'h-6 w-auto' : 'h-9 w-auto'}
          />
        </Link>
        {!isMobile && (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-[6px] text-ink-muted hover:text-ink-primary hover:bg-sidebar-hover transition-colors duration-[150ms] ease-swiss-out"
          >
            {collapsed ? (
              <PanelLeftOpen className="w-[18px] h-[18px]" strokeWidth={1.75} />
            ) : (
              <PanelLeftClose className="w-[18px] h-[18px]" strokeWidth={1.75} />
            )}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-hidden px-3 py-2.5 space-y-3" aria-label="Main Navigation">
        {navGroups.map((group) => {
          const visibleItems = group.items.filter((i) => i.visible);
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.title}>
              {(!collapsed || isMobile) && (
                <p className="px-2.5 mb-1 text-[11px] font-medium uppercase tracking-wider text-ink-muted">
                  {group.title}
                </p>
              )}
              <div className="space-y-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <NavLink
                      key={item.to}
                      to={item.to}
                      title={collapsed && !isMobile ? item.label : undefined}
                      className={({ isActive }) =>
                        clsx(
                          'flex items-center gap-2.5 px-2.5 h-[34px] rounded-[6px] text-[14px] font-normal transition-colors duration-[150ms] ease-swiss-out dark:focus-visible:outline-none dark:focus-visible:bg-sidebar-hover',
                          isActive
                            ? 'bg-sidebar-selected text-ink-primary font-bold border-l-2 border-accent rounded-l-none dark:border-l-0 dark:rounded-[6px] dark:font-medium'
                            : 'text-ink-secondary hover:text-ink-primary hover:bg-sidebar-hover'
                        )
                      }
                    >
                      <Icon className="w-4 h-4 shrink-0" strokeWidth={1.75} />
                      {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-line dark:border-white/[0.03] p-2.5 shrink-0 space-y-2">
        <div className="flex items-center gap-2.5 px-1.5 py-0.5">
          <div className="w-8 h-8 rounded-[6px] bg-sidebar-hover dark:bg-[#0D0D0D] text-ink-primary font-medium text-[12px] flex items-center justify-center shrink-0">
            {(user?.fullName || 'U').slice(0, 2).toUpperCase()}
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-medium text-ink-primary truncate">{user?.fullName}</p>
              <p className="text-[12px] text-ink-muted truncate">{formatRole(user?.role)}</p>
            </div>
          )}
        </div>
        {(!collapsed || isMobile) && (
          <div className="flex items-center justify-between px-1.5 pt-1.5 border-t border-line dark:border-white/[0.03]">
            <span className="text-[12px] text-ink-muted">Halftone Systems</span>
            <button
              type="button"
              onClick={handleLogout}
              className="text-[13px] text-danger hover:underline inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" strokeWidth={1.75} />
              Sign out
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-canvas text-ink-primary">
      {/* Desktop Sidebar */}
      <aside
        className={clsx(
          'hidden lg:block shrink-0 transition-all duration-[220ms] ease-swiss-out no-print',
          collapsed ? 'w-[72px]' : 'w-[248px]'
        )}
      >
        <div className="fixed top-0 bottom-0 left-0" style={{ width: collapsed ? 72 : 248 }}>
          <SidebarContent />
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print">
          <div className="fixed inset-0 bg-black/35 dark:bg-black/70" onClick={() => setMobileOpen(false)} />
          <div className="relative w-64 max-w-[80vw] h-full z-10">
            <SidebarContent isMobile />
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="relative z-10 m-3 p-2 h-9 w-9 rounded-[6px] bg-surface-elevated border border-line text-ink-primary"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-14 bg-header border-b border-divider dark:border-white/[0.04] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 no-print transition-colors duration-[180ms] ease-swiss-out">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-[6px] text-ink-secondary hover:bg-surface-hover"
            >
              <Menu className="w-5 h-5" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="flex items-center gap-2.5 h-9 px-3 rounded-[6px] bg-input-bg border border-input-border text-[13px] text-ink-muted hover:border-line-strong hover:text-ink-secondary w-full max-w-md transition-colors duration-[150ms] ease-swiss-out"
            >
              <Search className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
              <span className="truncate flex-1 text-left">
                Search proposals, properties, survey no., owners...
              </span>
              <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[11px] bg-surface-elevated border border-line text-ink-muted rounded-[4px]">
                Ctrl K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label="Toggle color theme"
              className="p-2 rounded-[6px] text-ink-secondary hover:text-ink-primary hover:bg-surface-hover transition-colors duration-[150ms] ease-swiss-out"
            >
              {theme === 'dark' ? (
                <Sun className="w-[18px] h-[18px]" strokeWidth={1.75} />
              ) : (
                <Moon className="w-[18px] h-[18px]" strokeWidth={1.75} />
              )}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifications"
                className="p-2 rounded-[6px] text-ink-secondary hover:text-ink-primary hover:bg-surface-hover relative transition-colors duration-[150ms] ease-swiss-out"
              >
                <Bell className="w-[18px] h-[18px]" strokeWidth={1.75} />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-accent" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-surface-elevated border border-line rounded-[8px] shadow-panel-lg p-3 z-40">
                  <div className="flex items-center justify-between pb-2.5 border-b border-divider">
                    <span className="text-[13px] font-bold text-ink-primary">Notifications</span>
                    <span className="text-[12px] text-ink-muted">{unreadCount} unread</span>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-divider">
                    {notifications.length === 0 ? (
                      <p className="py-6 text-center text-[13px] text-ink-muted">No notifications</p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          onClick={() => !n.isRead && markReadMut.mutate(n.id)}
                          className="py-2.5 px-1.5 cursor-pointer hover:bg-surface-hover rounded-[4px] transition-colors duration-[150ms]"
                        >
                          <p className="text-[13px] font-bold text-ink-primary">{n.title}</p>
                          <p className="text-[12px] text-ink-secondary mt-0.5">{n.message}</p>
                          <p className="text-[12px] text-ink-muted mt-1 tabular-nums">
                            {formatDate(n.createdAt, { includeTime: true })}
                          </p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setProfileOpen((v) => !v)}
                className="flex items-center gap-2.5 px-2.5 h-9 rounded-[6px] hover:bg-surface-hover text-[14px] transition-colors duration-[150ms] ease-swiss-out"
              >
                <span className="hidden sm:inline font-normal text-ink-primary">
                  {user?.fullName}
                </span>
                <span className="px-2.5 py-0.5 rounded-full text-[12px] font-normal bg-surface-hover dark:bg-white/[0.06] text-ink-secondary">
                  {formatRole(user?.role)}
                </span>
              </button>
              {profileOpen && (
                <div className="absolute right-0 mt-2 w-52 bg-surface-elevated border border-line rounded-[8px] shadow-panel-lg p-1.5 z-40">
                  <Link
                    to="/settings/profile"
                    onClick={() => setProfileOpen(false)}
                    className="block px-3 py-2 text-[13px] rounded-[6px] hover:bg-surface-hover text-ink-primary transition-colors duration-[150ms]"
                  >
                    Profile &amp; Preferences
                  </Link>
                  <Link
                    to="/settings/security"
                    onClick={() => setProfileOpen(false)}
                    className="block px-3 py-2 text-[13px] rounded-[6px] hover:bg-surface-hover text-ink-primary transition-colors duration-[150ms]"
                  >
                    Security &amp; MFA
                  </Link>
                  <hr className="my-1 border-divider" />
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full text-left px-3 py-2 text-[13px] rounded-[6px] hover:bg-surface-hover text-danger transition-colors duration-[150ms]"
                  >
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          <Outlet />
        </main>
      </div>

      {/* Global Command Palette (Ctrl+K) */}
      <Dialog
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        title="Global Smart Search"
        description="Search across loan proposals and registered properties by name, mobile, survey number, or record ID."
        maxWidth="max-w-2xl"
      >
        <div className="space-y-4">
          <input
            autoFocus
            type="text"
            value={cmdQuery}
            onChange={(e) => setCmdQuery(e.target.value)}
            placeholder="Type at least 2 characters (e.g. Reddy, 125/2A, RPRG/PD/2026)..."
            className="w-full h-10 px-3 rounded-[6px] bg-input-bg border border-input-border text-[14px] text-ink-primary placeholder:text-input-placeholder focus:border-line-strong dark:focus:border-[#404040] focus:outline-none transition-colors duration-[160ms] ease-swiss-out"
          />

          {cmdLoading && <p className="text-[13px] text-ink-muted">Searching...</p>}

          {cmdResults && (
            <div className="space-y-4 max-h-80 overflow-y-auto">
              <div>
                <p className="text-[12px] font-bold text-ink-muted mb-1.5">
                  Loan Proposals ({cmdResults.proposals?.length || 0})
                </p>
                {cmdResults.proposals?.length === 0 ? (
                  <p className="text-[13px] text-ink-muted">No matching proposals.</p>
                ) : (
                  <div className="space-y-1">
                    {cmdResults.proposals.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setCmdOpen(false);
                          navigate(`/proposals/${p.id}`);
                        }}
                        className="w-full text-left px-3 py-2.5 rounded-[6px] hover:bg-surface-hover flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-[14px] font-bold text-ink-primary">{p.proposalNumber}</p>
                          <p className="text-[13px] text-ink-secondary">
                            {p.borrowerPartyId?.name || 'Draft'} — {p.loanTypeLabel || 'Loan'}
                          </p>
                        </div>
                        <span className="text-[13px] text-accent">Open</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <p className="text-[12px] font-bold text-ink-muted mb-1.5">
                  Properties ({cmdResults.properties?.length || 0})
                </p>
                {cmdResults.properties?.length === 0 ? (
                  <p className="text-[13px] text-ink-muted">No matching properties.</p>
                ) : (
                  <div className="space-y-1">
                    {cmdResults.properties.map((pr) => (
                      <button
                        key={pr.id}
                        type="button"
                        onClick={() => {
                          setCmdOpen(false);
                          navigate(`/properties/${pr.id}`);
                        }}
                        className="w-full text-left px-3 py-2.5 rounded-[6px] hover:bg-surface-hover flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-[14px] font-bold text-ink-primary">{pr.propertyNumber}</p>
                          <p className="text-[13px] text-ink-secondary">
                            {pr.description || pr.landmark || 'Property'} — Sy.{' '}
                            {(pr.parcels || []).map((x) => x.surveyNumber).filter(Boolean).join(', ')}
                          </p>
                        </div>
                        <span className="text-[13px] text-accent">Open</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="flex justify-end pt-3 border-t border-divider">
            <button
              type="button"
              onClick={() => {
                setCmdOpen(false);
                navigate(`/search?q=${encodeURIComponent(cmdQuery)}`);
              }}
              className="text-[13px] text-accent hover:underline"
            >
              Open full search workspace →
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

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
import { Dialog } from '../components/ui/Dialog.jsx';
import { formatDate } from '../utils/format.js';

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

  // Ctrl+K / Cmd+K shortcut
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
    <div className="flex flex-col h-full bg-surface border-r border-line">
      <div className="h-16 px-4 flex items-center justify-between border-b border-line shrink-0">
        <Link to="/dashboard" className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-ink-primary text-surface flex items-center justify-center font-bold text-sm shrink-0">
            R
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink-primary truncate leading-tight">
                RPRG Portal
              </p>
              <p className="text-[11px] text-ink-muted truncate leading-tight">ATFMS</p>
            </div>
          )}
        </Link>
        {!isMobile && (
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-lg text-ink-muted hover:text-ink-primary hover:bg-surface-secondary"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4" /> : <PanelLeftClose className="w-4 h-4" />}
          </button>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Main Navigation">
        {navGroups.map((group) => {
          const visibleItems = group.items.filter((i) => i.visible);
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.title}>
              {(!collapsed || isMobile) && (
                <p className="px-2.5 mb-1.5 text-[11px] font-semibold text-ink-muted tracking-wide uppercase">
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
                          'flex items-center gap-2.5 px-2.5 h-9 rounded-lg text-[14px] font-medium transition-colors duration-150',
                          isActive
                            ? 'bg-accent/10 text-accent'
                            : 'text-ink-secondary hover:text-ink-primary hover:bg-surface-secondary'
                        )
                      }
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          );
        })}
      </nav>

      <div className="border-t border-line p-3 shrink-0 space-y-2">
        <div className="flex items-center gap-2.5 px-1.5 py-1">
          <div className="w-8 h-8 rounded-full bg-accent/15 text-accent font-semibold text-xs flex items-center justify-center shrink-0">
            {(user?.fullName || 'U').slice(0, 2).toUpperCase()}
          </div>
          {(!collapsed || isMobile) && (
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-ink-primary truncate">{user?.fullName}</p>
              <p className="text-[11px] text-ink-muted truncate">{user?.role}</p>
            </div>
          )}
        </div>
        {(!collapsed || isMobile) && (
          <div className="flex items-center justify-between px-1.5">
            <span className="text-[11px] text-ink-muted">Powered by Halftone Systems</span>
            <button
              type="button"
              onClick={handleLogout}
              className="text-xs text-danger hover:underline inline-flex items-center gap-1"
            >
              <LogOut className="w-3.5 h-3.5" />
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
          'hidden lg:block shrink-0 transition-all duration-200 no-print',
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
          <div className="fixed inset-0 bg-black/40" onClick={() => setMobileOpen(false)} />
          <div className="relative w-64 max-w-[80vw] h-full z-10">
            <SidebarContent isMobile />
          </div>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            className="relative z-10 m-3 p-2 h-9 w-9 rounded-full bg-surface text-ink-primary"
            aria-label="Close navigation"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-surface border-b border-line px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30 no-print">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg text-ink-secondary hover:bg-surface-secondary"
            >
              <Menu className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => setCmdOpen(true)}
              className="flex items-center gap-2.5 h-9 px-3 rounded-[9px] bg-surface-secondary border border-line text-sm text-ink-muted hover:border-line-strong w-full max-w-md transition-colors"
            >
              <Search className="w-4 h-4 shrink-0" />
              <span className="truncate flex-1 text-left">
                Search proposals, properties, survey no., owners...
              </span>
              <kbd className="hidden sm:inline-block px-1.5 py-0.5 text-[11px] bg-surface border border-line rounded">
                Ctrl K
              </kbd>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label="Toggle color theme"
              className="p-2 rounded-lg text-ink-secondary hover:text-ink-primary hover:bg-surface-secondary"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((v) => !v)}
                aria-label="Notifications"
                className="p-2 rounded-lg text-ink-secondary hover:text-ink-primary hover:bg-surface-secondary relative"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-accent" />
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-surface border border-line rounded-xl shadow-xl p-3 z-40">
                  <div className="flex items-center justify-between pb-2 border-b border-line">
                    <span className="text-xs font-semibold text-ink-primary">Notifications</span>
                    <span className="text-[11px] text-ink-muted">{unreadCount} unread</span>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-line">
                    {notifications.length === 0 ? (
                      <p className="py-6 text-center text-xs text-ink-muted">No notifications</p>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.id}
                          onClick={() => !n.isRead && markReadMut.mutate(n.id)}
                          className="py-2.5 px-1 cursor-pointer hover:bg-surface-secondary rounded"
                        >
                          <p className="text-xs font-medium text-ink-primary">{n.title}</p>
                          <p className="text-[11px] text-ink-secondary mt-0.5">{n.message}</p>
                          <p className="text-[11px] text-ink-muted mt-1">{formatDate(n.createdAt, { includeTime: true })}</p>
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
                className="flex items-center gap-2 px-2.5 h-9 rounded-lg hover:bg-surface-secondary text-sm"
              >
                <span className="hidden sm:inline font-medium text-ink-primary">{user?.fullName}</span>
                <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-surface-secondary border border-line text-ink-secondary">
                  {user?.role}
                </span>
              </button>
              {profileOpen && (
                <div className="absolute right-0 mt-2 w-52 bg-surface border border-line rounded-xl shadow-xl p-1.5 z-40">
                  <Link
                    to="/settings/profile"
                    onClick={() => setProfileOpen(false)}
                    className="block px-3 py-2 text-xs rounded-lg hover:bg-surface-secondary text-ink-primary"
                  >
                    Profile &amp; Preferences
                  </Link>
                  <Link
                    to="/settings/security"
                    onClick={() => setProfileOpen(false)}
                    className="block px-3 py-2 text-xs rounded-lg hover:bg-surface-secondary text-ink-primary"
                  >
                    Security &amp; MFA
                  </Link>
                  <hr className="my-1 border-line" />
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full text-left px-3 py-2 text-xs rounded-lg hover:bg-surface-secondary text-danger"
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
            className="w-full h-11 px-3.5 rounded-[10px] bg-surface-secondary border border-line-strong text-[15px] text-ink-primary"
          />

          {cmdLoading && <p className="text-xs text-ink-muted">Searching...</p>}

          {cmdResults && (
            <div className="space-y-4 max-h-80 overflow-y-auto">
              <div>
                <p className="text-xs font-semibold text-ink-muted uppercase mb-1.5">
                  Loan Proposals ({cmdResults.proposals?.length || 0})
                </p>
                {cmdResults.proposals?.length === 0 ? (
                  <p className="text-xs text-ink-muted">No matching proposals.</p>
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
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-surface-secondary flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-medium text-ink-primary">{p.proposalNumber}</p>
                          <p className="text-xs text-ink-secondary">
                            {p.borrowerPartyId?.name || 'Draft'} — {p.loanTypeLabel || 'Loan'}
                          </p>
                        </div>
                        <span className="text-xs text-accent">Open</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <p className="text-xs font-semibold text-ink-muted uppercase mb-1.5">
                  Properties ({cmdResults.properties?.length || 0})
                </p>
                {cmdResults.properties?.length === 0 ? (
                  <p className="text-xs text-ink-muted">No matching properties.</p>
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
                        className="w-full text-left px-3 py-2 rounded-lg hover:bg-surface-secondary flex items-center justify-between gap-3"
                      >
                        <div>
                          <p className="text-sm font-medium text-ink-primary">{pr.propertyNumber}</p>
                          <p className="text-xs text-ink-secondary">
                            {pr.description || pr.landmark || 'Property'} — Sy.{' '}
                            {(pr.parcels || []).map((x) => x.surveyNumber).filter(Boolean).join(', ')}
                          </p>
                        </div>
                        <span className="text-xs text-accent">Open</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="flex justify-end pt-2 border-t border-line">
            <button
              type="button"
              onClick={() => {
                setCmdOpen(false);
                navigate(`/search?q=${encodeURIComponent(cmdQuery)}`);
              }}
              className="text-xs font-medium text-accent hover:underline"
            >
              Open full search workspace →
            </button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

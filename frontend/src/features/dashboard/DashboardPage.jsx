import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  Plus,
  Building2,
  FileText,
  AlertCircle,
  Clock,
  ArrowUpRight,
} from 'lucide-react';
import { dashboardApi } from '../../services/masters.api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useTheme } from '../../context/ThemeContext.jsx';
import { PERMISSIONS } from '../../constants/index.js';
import { PageHeader, PermissionGuard } from '../../components/shared/PageHeader.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { LoadingSkeleton, ErrorState } from '../../components/ui/FeedbackStates.jsx';
import { formatDate, formatINR } from '../../utils/format.js';

const CHART_COLORS_LIGHT = ['#003FFF', '#15803D', '#B45309', '#52525B', '#DC2626'];
const CHART_COLORS_DARK = ['#60A5FA', '#4ADE80', '#FBBF24', '#A3A3A3', '#F87171'];

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--surface-elevated)',
  border: '1px solid var(--border-strong)',
  borderRadius: '8px',
  boxShadow: 'var(--shadow-md)',
  color: 'var(--text-primary)',
  fontFamily: 'Arimo, sans-serif',
  fontSize: '13px',
};

export function DashboardPage() {
  const { user } = useAuth();
  const { theme } = useTheme();
  const isDark =
    theme === 'dark' ||
    (theme === 'system' &&
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches);
  const chartColors = isDark ? CHART_COLORS_DARK : CHART_COLORS_LIGHT;

  const {
    data: summary,
    isLoading: sumLoading,
    error: sumError,
    refetch,
  } = useQuery({
    queryKey: ['dashboard-summary'],
    queryFn: dashboardApi.summary,
  });

  const { data: trends } = useQuery({
    queryKey: ['dashboard-trends'],
    queryFn: dashboardApi.trends,
  });

  const { data: attention = [] } = useQuery({
    queryKey: ['dashboard-attention'],
    queryFn: dashboardApi.attention,
  });

  const { data: activity = [] } = useQuery({
    queryKey: ['dashboard-activity'],
    queryFn: dashboardApi.activity,
  });

  if (sumLoading) return <LoadingSkeleton rows={8} />;
  if (sumError) {
    return <ErrorState message="Failed to load workspace dashboard." onRetry={refetch} />;
  }

  const m = summary?.metrics || {};
  const kpis = [
    {
      label: 'Total Loan Proposals',
      value: m.totalProposals ?? 0,
      note: 'Active non-archived proposals',
    },
    {
      label: 'Registered Properties',
      value: m.registeredProperties ?? 0,
      note: 'Distinct master property records',
    },
    {
      label: 'Active Proposals',
      value: m.activeProposals ?? 0,
      note: 'Open information records',
    },
    {
      label: 'Pending Documents',
      value: m.pendingDocuments ?? 0,
      note: 'Proposals awaiting checklist items',
    },
    {
      label: 'Total Requested Loan Amount',
      value: formatINR(m.totalRequestedLoanAmount || '0', { compact: true }),
      sub: formatINR(m.totalRequestedLoanAmount || '0'),
      note: 'Sum of requested amounts (not sanctioned)',
    },
    {
      label: 'Recently Updated (7d)',
      value: m.recentlyUpdatedRecords ?? 0,
      note: 'Proposals & properties updated',
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Welcome, ${user?.fullName || 'Employee'}`}
        subtitle={`${formatDate(new Date())} · RPRG Law Firm — Asset-Backed Transaction Finance Management System`}
        actions={
          <>
            <PermissionGuard permission={PERMISSIONS.PROPERTIES_CREATE}>
              <Link to="/properties/new">
                <Button variant="secondary">
                  <Building2 className="w-4 h-4" strokeWidth={1.75} />
                  Register Property
                </Button>
              </Link>
            </PermissionGuard>
            <PermissionGuard permission={PERMISSIONS.PROPOSALS_CREATE}>
              <Link to="/proposals/new">
                <Button>
                  <Plus className="w-4 h-4" strokeWidth={1.75} />
                  Create Loan Proposal
                </Button>
              </Link>
            </PermissionGuard>
          </>
        }
      />

      {/* Key Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
        {kpis.map((k) => (
          <div key={k.label} className="bg-surface border border-line rounded-[8px] p-5">
            <p className="text-[13px] font-normal text-ink-secondary">{k.label}</p>
            <p className="text-[32px] font-normal tracking-[-0.9px] leading-[1.15] text-ink-primary mt-2 tabular-nums">
              {k.value}
            </p>
            {k.sub && (
              <p className="text-[13px] text-ink-secondary tabular-nums mt-1">{k.sub}</p>
            )}
            <p className="text-[12px] text-ink-muted mt-1.5">{k.note}</p>
          </div>
        ))}
      </div>

      {/* Visualizations */}
      {trends && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="bg-surface border border-line rounded-[8px] p-6">
            <h2 className="text-[20px] font-normal tracking-[-0.4px] text-ink-primary mb-1">
              Monthly Proposal Registrations
            </h2>
            <p className="text-[13px] text-ink-muted mb-5">
              Count of proposals created per month
            </p>
            <div className="h-64">
              {trends.monthlyProposals?.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={trends.monthlyProposals}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--divider)" vertical={false} />
                    <XAxis
                      dataKey="label"
                      tick={{ fill: 'var(--text-secondary)', fontSize: 12, fontFamily: 'Arimo, sans-serif' }}
                      axisLine={{ stroke: 'var(--border)' }}
                      tickLine={{ stroke: 'var(--border)' }}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: 'var(--text-secondary)', fontSize: 12, fontFamily: 'Arimo, sans-serif' }}
                      axisLine={{ stroke: 'var(--border)' }}
                      tickLine={{ stroke: 'var(--border)' }}
                    />
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      itemStyle={{ color: 'var(--text-primary)' }}
                      labelStyle={{ color: 'var(--text-secondary)', marginBottom: '4px' }}
                      cursor={{ fill: 'var(--surface-hover)', opacity: 0.6 }}
                    />
                    <Bar dataKey="count" name="Proposals" fill="var(--accent)" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-[13px] text-ink-muted">
                  No proposal registrations in recent months
                </div>
              )}
            </div>
          </div>

          <div className="bg-surface border border-line rounded-[8px] p-6">
            <h2 className="text-[20px] font-normal tracking-[-0.4px] text-ink-primary mb-1">
              Proposal Status Distribution
            </h2>
            <p className="text-[13px] text-ink-muted mb-5">
              Internal tracking statuses across active records
            </p>
            <div className="h-64">
              {trends.statusDistribution?.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={trends.statusDistribution}
                      dataKey="count"
                      nameKey="status"
                      cx="50%"
                      cy="50%"
                      outerRadius={82}
                      stroke="var(--surface)"
                      strokeWidth={2}
                      labelLine={{ stroke: 'var(--border-strong)' }}
                      label={({ name, value, x, y, textAnchor }) => (
                        <text
                          x={x}
                          y={y}
                          fill="var(--text-secondary)"
                          textAnchor={textAnchor}
                          dominantBaseline="central"
                          fontSize={12}
                          fontFamily="Arimo, sans-serif"
                        >
                          {`${name} (${value})`}
                        </text>
                      )}
                    >
                      {trends.statusDistribution.map((_, idx) => (
                        <Cell key={idx} fill={chartColors[idx % chartColors.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={TOOLTIP_STYLE}
                      itemStyle={{ color: 'var(--text-primary)' }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-[13px] text-ink-muted">
                  No status data available
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Recent Tables */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="bg-surface border border-line rounded-[8px] p-6">
          <div className="flex items-center justify-between pb-3 mb-2 border-b border-divider">
            <h2 className="text-[16px] font-medium text-ink-primary flex items-center gap-2">
              <FileText className="w-4 h-4 text-ink-muted" strokeWidth={1.75} />
              Recent Loan Proposals
            </h2>
            <Link
              to="/proposals"
              className="text-[13px] text-ink-secondary hover:text-ink-primary inline-flex items-center gap-1 transition-colors"
            >
              View all <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.75} />
            </Link>
          </div>
          {summary?.recentProposals?.length === 0 ? (
            <p className="text-[13px] text-ink-muted py-6 text-center">
              No loan proposals recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-divider">
              {summary.recentProposals.map((p) => (
                <Link
                  key={p.id}
                  to={`/proposals/${p.id}`}
                  className="py-3 flex items-center justify-between gap-3 hover:bg-surface-hover px-2 rounded-[6px] transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium text-ink-primary truncate">
                      {p.proposalNumber} · {p.borrowerName}
                    </p>
                    <p className="text-[13px] text-ink-secondary">
                      {p.loanTypeLabel} · {p.status}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[14px] font-normal tabular-nums text-ink-primary">
                      {formatINR(p.requestedLoanAmount, { compact: true })}
                    </p>
                    <p className="text-[12px] text-ink-muted tabular-nums">
                      {formatDate(p.updatedAt)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="bg-surface border border-line rounded-[8px] p-6">
          <div className="flex items-center justify-between pb-3 mb-2 border-b border-divider">
            <h2 className="text-[16px] font-medium text-ink-primary flex items-center gap-2">
              <Building2 className="w-4 h-4 text-ink-muted" strokeWidth={1.75} />
              Recent Properties
            </h2>
            <Link
              to="/properties"
              className="text-[13px] text-ink-secondary hover:text-ink-primary inline-flex items-center gap-1 transition-colors"
            >
              View all <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.75} />
            </Link>
          </div>
          {summary?.recentProperties?.length === 0 ? (
            <p className="text-[13px] text-ink-muted py-6 text-center">
              No properties registered yet.
            </p>
          ) : (
            <div className="divide-y divide-divider">
              {summary.recentProperties.map((pr) => (
                <Link
                  key={pr.id}
                  to={`/properties/${pr.id}`}
                  className="py-3 flex items-center justify-between gap-3 hover:bg-surface-hover px-2 rounded-[6px] transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium text-ink-primary truncate">
                      {pr.propertyNumber} · {pr.ownerNames}
                    </p>
                    <p className="text-[13px] text-ink-secondary truncate">
                      {pr.location} · {pr.extent}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-[14px] font-normal tabular-nums text-ink-primary">
                      {formatINR(pr.marketValue, { compact: true })}
                    </p>
                    <p className="text-[12px] text-ink-muted tabular-nums">
                      {formatDate(pr.updatedAt)}
                    </p>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Attention Required & Recent Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="bg-surface border border-line rounded-[8px] p-6">
          <h2 className="text-[16px] font-medium text-ink-primary flex items-center gap-2 pb-3 mb-2 border-b border-divider">
            <AlertCircle className="w-4 h-4 text-warning" strokeWidth={1.75} />
            Attention Required
          </h2>
          {attention.length === 0 ? (
            <p className="text-[13px] text-ink-muted py-6 text-center">
              No pending items requiring attention.
            </p>
          ) : (
            <div className="divide-y divide-divider">
              {attention.map((item, idx) => (
                <Link
                  key={idx}
                  to={item.route}
                  className="py-3 flex items-center justify-between gap-3 hover:bg-surface-hover px-2 rounded-[6px] transition-colors"
                >
                  <div className="min-w-0">
                    <p className="text-[14px] font-medium text-ink-primary truncate">
                      {item.reference} — {item.title}
                    </p>
                    <p className="text-[13px] text-ink-secondary">{item.reason}</p>
                  </div>
                  <span className="text-[13px] text-ink-secondary shrink-0">Review</span>
                </Link>
              ))}
            </div>
          )}
        </div>

        <div className="bg-surface border border-line rounded-[8px] p-6">
          <h2 className="text-[16px] font-medium text-ink-primary flex items-center gap-2 pb-3 mb-2 border-b border-divider">
            <Clock className="w-4 h-4 text-ink-muted" strokeWidth={1.75} />
            Recent Activity
          </h2>
          {activity.length === 0 ? (
            <p className="text-[13px] text-ink-muted py-6 text-center">No recent activity.</p>
          ) : (
            <div className="divide-y divide-divider max-h-72 overflow-y-auto">
              {activity.map((a) => (
                <div key={a.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[13px] font-medium text-ink-primary">
                      {a.actorName} ·{' '}
                      <span className="font-normal text-ink-secondary">{a.action}</span>
                    </p>
                    <p className="text-[13px] text-ink-secondary truncate">{a.description}</p>
                  </div>
                  <span className="text-[12px] text-ink-muted shrink-0 tabular-nums">
                    {formatDate(a.timestamp, { includeTime: true })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

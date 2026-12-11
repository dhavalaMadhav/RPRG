import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Download, RotateCcw } from 'lucide-react';
import { adminApi, reportsApi } from '../../services/masters.api.js';
import { propertiesApi } from '../../services/properties.api.js';
import { proposalsApi } from '../../services/proposals.api.js';
import { extractApiError } from '../../services/apiClient.js';
import { useToast } from '../../context/ToastContext.jsx';
import { PERMISSIONS } from '../../constants/index.js';
import { PageHeader, PermissionGuard } from '../../components/shared/PageHeader.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input, Select } from '../../components/ui/FormControls.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { Drawer } from '../../components/ui/Dialog.jsx';
import { EmptyState, LoadingSkeleton, ErrorState } from '../../components/ui/FeedbackStates.jsx';
import { formatDate, formatRole } from '../../utils/format.js';

export function AuditLogsPage() {
  const toast = useToast();
  const [selectedLog, setSelectedLog] = useState(null);
  const [filters, setFilters] = useState({
    search: '',
    actorRole: '',
    action: '',
    resourceType: '',
    result: '',
    page: 1,
    limit: 25,
  });

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['audit-logs', filters],
    queryFn: () =>
      adminApi.listAuditLogs({
        ...filters,
        actorRole: filters.actorRole || undefined,
        action: filters.action || undefined,
        resourceType: filters.resourceType || undefined,
        result: filters.result || undefined,
      }),
  });

  const handleExport = async (format) => {
    try {
      const res = await reportsApi.exportFile({ type: 'AUDIT', format });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `RPRG_AuditLogs.${format.toLowerCase()}`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Audit logs exported (${format}).`);
    } catch (err) {
      toast.error(extractApiError(err));
    }
  };

  const columns = [
    {
      accessorKey: 'timestamp',
      header: 'Timestamp',
      cell: ({ row }) => (
        <span className="text-[12px] text-ink-muted tabular-nums whitespace-nowrap">
          {formatDate(row.original.timestamp, { includeTime: true })}
        </span>
      ),
    },
    { accessorKey: 'actorName', header: 'Employee', cell: ({ row }) => row.original.actorName || 'System' },
    {
      accessorKey: 'actorRole',
      header: 'Role',
      cell: ({ row }) => (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-surface-hover dark:bg-white/[0.06] text-[12px] font-normal text-ink-secondary whitespace-nowrap">
          {formatRole(row.original.actorRole)}
        </span>
      ),
    },
    {
      accessorKey: 'action',
      header: 'Action',
      cell: ({ row }) => (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-surface-hover dark:bg-white/[0.06] text-[12px] font-normal text-ink-secondary">
          {row.original.action}
        </span>
      ),
    },
    { accessorKey: 'resourceType', header: 'Resource' },
    {
      accessorKey: 'resourceNumber',
      header: 'Record ID',
      cell: ({ row }) => row.original.resourceNumber || '—',
    },
    {
      accessorKey: 'description',
      header: 'Description',
      cell: ({ row }) => <span className="line-clamp-1 max-w-xs">{row.original.description}</span>,
    },
    {
      accessorKey: 'result',
      header: 'Result',
      cell: ({ row }) => (
        <span
          className={`text-xs font-semibold ${
            row.original.result === 'SUCCESS' ? 'text-success' : 'text-danger'
          }`}
        >
          {row.original.result}
        </span>
      ),
    },
  ];

  const items = data?.data || [];
  const pagination = data?.pagination || { page: 1, limit: 25, total: 0, totalPages: 1 };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Audit Logs"
        subtitle="Append-only security and business event history. Click any entry to inspect metadata."
        breadcrumbs={[{ label: 'Overview', to: '/dashboard' }, { label: 'Audit Logs' }]}
        actions={
          <PermissionGuard permission={PERMISSIONS.REPORTS_EXPORT}>
            <Button variant="secondary" onClick={() => handleExport('XLSX')}>
              <Download className="w-4 h-4" />
              Export XLSX
            </Button>
          </PermissionGuard>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
        <Input
          placeholder="Search description, record ID, employee..."
          value={filters.search}
          onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
        />
        <Select
          placeholder="All Roles"
          value={filters.actorRole}
          onChange={(e) => setFilters((f) => ({ ...f, actorRole: e.target.value, page: 1 }))}
          options={[
            { value: 'SUPER_ADMIN', label: 'Super Admin' },
            { value: 'EDITOR', label: 'Editor' },
            { value: 'VIEWER', label: 'Viewer' },
          ]}
        />
        <Select
          placeholder="All Actions"
          value={filters.action}
          onChange={(e) => setFilters((f) => ({ ...f, action: e.target.value, page: 1 }))}
          options={[
            'CREATE',
            'VIEW',
            'UPDATE',
            'ARCHIVE',
            'RESTORE',
            'LINK_PROPERTY',
            'UNLINK_PROPERTY',
            'UPLOAD_FILE',
            'DOWNLOAD_FILE',
            'GENERATE_REPORT',
            'EXPORT',
            'REVEAL_KYC',
            'LOGIN',
            'LOGIN_FAILURE',
            'LOGOUT',
          ].map((a) => ({ value: a, label: a }))}
        />
        <Select
          placeholder="All Resources"
          value={filters.resourceType}
          onChange={(e) => setFilters((f) => ({ ...f, resourceType: e.target.value, page: 1 }))}
          options={['PROPOSAL', 'PROPERTY', 'REPORT', 'MEDIA', 'DOCUMENT', 'USER', 'AUTH'].map(
            (r) => ({ value: r, label: r })
          )}
        />
        <Select
          placeholder="All Results"
          value={filters.result}
          onChange={(e) => setFilters((f) => ({ ...f, result: e.target.value, page: 1 }))}
          options={[
            { value: 'SUCCESS', label: 'Success' },
            { value: 'DENIED', label: 'Denied' },
            { value: 'FAILURE', label: 'Failure' },
          ]}
        />
      </div>

      {error ? (
        <ErrorState message={extractApiError(error)} onRetry={refetch} />
      ) : (
        <DataTable
          data={items}
          columns={columns}
          isLoading={isLoading}
          onRowClick={setSelectedLog}
        />
      )}

      <Pagination
        page={pagination.page}
        totalPages={pagination.totalPages}
        total={pagination.total}
        limit={pagination.limit}
        onPageChange={(page) => setFilters((f) => ({ ...f, page }))}
      />

      <Drawer
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title="Audit Event Details"
      >
        {selectedLog && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-ink-muted block">Timestamp</span>
                <strong>{formatDate(selectedLog.timestamp, { includeTime: true })}</strong>
              </div>
              <div>
                <span className="text-ink-muted block">Request ID</span>
                <strong className="font-mono">{selectedLog.requestId || '—'}</strong>
              </div>
              <div>
                <span className="text-ink-muted block">Actor</span>
                <strong>{selectedLog.actorName} ({formatRole(selectedLog.actorRole)})</strong>
              </div>
              <div>
                <span className="text-ink-muted block">IP Address</span>
                <strong>{selectedLog.ipAddress || '—'}</strong>
              </div>
            </div>
            <div>
              <span className="text-xs text-ink-muted block mb-1">Description</span>
              <p className="p-3 rounded-lg bg-surface-secondary border border-line">
                {selectedLog.description}
              </p>
            </div>
            {selectedLog.changes && (
              <div>
                <span className="text-xs text-ink-muted block mb-1">Redacted Metadata / Changes</span>
                <pre className="p-3 rounded-lg bg-surface-secondary border border-line text-xs overflow-auto">
                  {JSON.stringify(selectedLog.changes, null, 2)}
                </pre>
              </div>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}

export function ArchivedRecordsPage() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['archived-records'],
    queryFn: adminApi.listArchived,
  });

  const restorePropMut = useMutation({
    mutationFn: propertiesApi.restore,
    onSuccess: () => {
      toast.success('Property restored to active register.');
      queryClient.invalidateQueries({ queryKey: ['archived-records'] });
      queryClient.invalidateQueries({ queryKey: ['properties'] });
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  const restoreProposalMut = useMutation({
    mutationFn: proposalsApi.restore,
    onSuccess: () => {
      toast.success('Loan proposal restored to active register.');
      queryClient.invalidateQueries({ queryKey: ['archived-records'] });
      queryClient.invalidateQueries({ queryKey: ['proposals'] });
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  if (isLoading) return <LoadingSkeleton rows={6} />;
  if (error) return <ErrorState message={extractApiError(error)} onRetry={refetch} />;

  const proposals = data?.proposals || [];
  const properties = data?.properties || [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Archived Records"
        subtitle="Soft-deleted proposals and properties. Restoring returns them to active search and registers."
        breadcrumbs={[{ label: 'Overview', to: '/dashboard' }, { label: 'Archived Records' }]}
      />

      {proposals.length === 0 && properties.length === 0 ? (
        <EmptyState title="No archived records" description="Archived proposals and properties will appear here." />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-surface border border-line rounded-xl p-5 space-y-3">
            <h2 className="text-base font-semibold">Archived Loan Proposals ({proposals.length})</h2>
            <div className="divide-y divide-line">
              {proposals.map((p) => (
                <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">{p.proposalNumber}</p>
                    <p className="text-xs text-ink-secondary">
                      {p.borrowerPartyId?.name || 'Draft'} · Reason: {p.deletionReason}
                    </p>
                    <p className="text-[12px] text-ink-muted">
                      Archived {formatDate(p.deletedAt, { includeTime: true })}
                    </p>
                  </div>
                  <PermissionGuard permission={PERMISSIONS.PROPOSALS_RESTORE}>
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={restoreProposalMut.isPending}
                      onClick={() => restoreProposalMut.mutate(p.id)}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restore
                    </Button>
                  </PermissionGuard>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-surface border border-line rounded-xl p-5 space-y-3">
            <h2 className="text-base font-semibold">Archived Properties ({properties.length})</h2>
            <div className="divide-y divide-line">
              {properties.map((pr) => (
                <div key={pr.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold">{pr.propertyNumber}</p>
                    <p className="text-xs text-ink-secondary">
                      {pr.description || 'Property'} · Reason: {pr.deletionReason}
                    </p>
                    <p className="text-[12px] text-ink-muted">
                      Archived {formatDate(pr.deletedAt, { includeTime: true })}
                    </p>
                  </div>
                  <PermissionGuard permission={PERMISSIONS.PROPERTIES_RESTORE}>
                    <Button
                      size="sm"
                      variant="secondary"
                      loading={restorePropMut.isPending}
                      onClick={() => restorePropMut.mutate(pr.id)}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restore
                    </Button>
                  </PermissionGuard>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

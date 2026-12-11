import { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Download,
  Filter,
  RotateCcw,
  Eye,
  Pencil,
  Archive,
  FileBarChart,
} from 'lucide-react';
import { proposalsApi } from '../../services/proposals.api.js';
import { mastersApi, reportsApi } from '../../services/masters.api.js';
import { extractApiError } from '../../services/apiClient.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { PERMISSIONS } from '../../constants/index.js';
import { PageHeader, PermissionGuard } from '../../components/shared/PageHeader.jsx';
import { Button, IconButton } from '../../components/ui/Button.jsx';
import { Input, Select } from '../../components/ui/FormControls.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { StatusBadge } from '../../components/ui/StatusBadge.jsx';
import { ConfirmationDialog } from '../../components/ui/Dialog.jsx';
import { EmptyState, ErrorState } from '../../components/ui/FeedbackStates.jsx';
import { formatDate, formatINR } from '../../utils/format.js';

export function ProposalListPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPermission } = useAuth();

  const [showFilters, setShowFilters] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState(null);

  const [filters, setFilters] = useState({
    search: '',
    status: '',
    loanTypeId: '',
    bankId: '',
    fromDate: '',
    toDate: '',
    minAmount: '',
    maxAmount: '',
    docCompletion: '',
    page: 1,
    limit: 20,
    sortBy: 'updatedAt',
    sortOrder: 'desc',
  });

  const cleanParams = useMemo(() => {
    const out = {};
    for (const [k, v] of Object.entries(filters)) {
      if (v !== '' && v !== null && v !== undefined) out[k] = v;
    }
    return out;
  }, [filters]);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['proposals', cleanParams],
    queryFn: () => proposalsApi.list(cleanParams),
  });

  const { data: statuses = [] } = useQuery({
    queryKey: ['masters', 'PROPOSAL_STATUS'],
    queryFn: () => mastersApi.listByCategory('PROPOSAL_STATUS'),
  });
  const { data: loanTypes = [] } = useQuery({
    queryKey: ['masters', 'LOAN_TYPE'],
    queryFn: () => mastersApi.listByCategory('LOAN_TYPE'),
  });
  const { data: banks = [] } = useQuery({
    queryKey: ['masters', 'BANK'],
    queryFn: () => mastersApi.listByCategory('BANK'),
  });

  const archiveMut = useMutation({
    mutationFn: ({ id, reason }) => proposalsApi.archive(id, reason),
    onSuccess: () => {
      toast.success('Loan proposal archived.');
      setArchiveTarget(null);
      queryClient.invalidateQueries({ queryKey: ['proposals'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => toast.error(extractApiError(err, 'Unable to archive proposal.')),
  });

  const handleExport = async (format) => {
    try {
      const res = await reportsApi.exportFile({ type: 'PROPOSALS', format });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `RPRG_Proposals.${format.toLowerCase()}`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported proposal register (${format}).`);
    } catch (err) {
      toast.error(extractApiError(err, 'Export failed.'));
    }
  };

  const columns = [
    {
      accessorKey: 'proposalNumber',
      header: 'Proposal ID',
      meta: { sortKey: 'proposalNumber' },
      cell: ({ row }) => (
        <Link
          to={`/proposals/${row.original.id}`}
          className="font-medium text-ink-primary hover:text-accent hover:underline whitespace-nowrap tabular-nums"
          onClick={(e) => e.stopPropagation()}
        >
          {row.original.proposalNumber}
        </Link>
      ),
    },
    {
      id: 'borrower',
      header: 'Borrower Name',
      cell: ({ row }) => (
        <div className="flex items-center gap-2">
          <span>{row.original.borrowerPartyId?.name || 'Draft'}</span>
          {row.original.recordStatus === 'DRAFT' && <StatusBadge status="DRAFT" />}
        </div>
      ),
    },
    {
      id: 'mobile',
      header: 'Mobile No.',
      cell: ({ row }) => (
        <span className="tabular-nums">{row.original.borrowerPartyId?.mobile || '—'}</span>
      ),
    },
    {
      accessorKey: 'loanTypeLabel',
      header: 'Nature of Loan',
      cell: ({ row }) => row.original.loanTypeLabel || '—',
    },
    {
      accessorKey: 'requestedLoanAmount',
      header: 'Loan Amount Required',
      meta: { sortKey: 'requestedLoanAmount' },
      cell: ({ row }) => (
        <span className="tabular-nums whitespace-nowrap">
          {formatINR(row.original.requestedLoanAmount)}
        </span>
      ),
    },
    {
      accessorKey: 'bankName',
      header: 'Bank',
      cell: ({ row }) => row.original.bankName || '—',
    },
    {
      id: 'linkedProperties',
      header: 'Linked Properties',
      cell: ({ row }) => (
        <span className="tabular-nums">{row.original.linkedPropertyCount ?? 0}</span>
      ),
    },
    {
      id: 'docStatus',
      header: 'Document Status',
      cell: ({ row }) => {
        const list = row.original.documentChecklist || [];
        if (list.length === 0) return <StatusBadge status="NOT_PROVIDED" />;
        const pending = list.filter((c) => c.status === 'PENDING' || c.status === 'NOT_PROVIDED').length;
        return pending > 0 ? (
          <StatusBadge status="PENDING" labelOverride={`${pending} Pending`} />
        ) : (
          <StatusBadge status="YES" labelOverride="Provided" />
        );
      },
    },
    {
      accessorKey: 'status',
      header: 'Proposal Status',
      meta: { sortKey: 'status' },
      cell: ({ row }) => (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-surface-hover dark:bg-white/[0.06] text-[12px] font-normal text-ink-secondary whitespace-nowrap">
          {row.original.status}
        </span>
      ),
    },
    {
      accessorKey: 'proposalDate',
      header: 'Date',
      meta: { sortKey: 'proposalDate' },
      cell: ({ row }) => (
        <span className="text-[12px] text-ink-muted tabular-nums whitespace-nowrap">
          {formatDate(row.original.proposalDate)}
        </span>
      ),
    },
    {
      accessorKey: 'updatedAt',
      header: 'Last Updated',
      meta: { sortKey: 'updatedAt' },
      cell: ({ row }) => (
        <span className="text-[12px] text-ink-muted tabular-nums whitespace-nowrap">
          {formatDate(row.original.updatedAt)}
        </span>
      ),
    },
    {
      id: 'actions',
      header: 'Actions',
      enableHiding: false,
      cell: ({ row }) => (
        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <IconButton label="View Proposal" onClick={() => navigate(`/proposals/${row.original.id}`)}>
            <Eye className="w-4 h-4" />
          </IconButton>
          <PermissionGuard permission={PERMISSIONS.PROPOSALS_UPDATE}>
            <IconButton
              label="Edit Proposal"
              onClick={() => navigate(`/proposals/${row.original.id}/edit`)}
            >
              <Pencil className="w-4 h-4" />
            </IconButton>
          </PermissionGuard>
          <PermissionGuard permission={PERMISSIONS.REPORTS_GENERATE}>
            <IconButton
              label="Generate Report"
              onClick={() =>
                navigate(`/reports/new?resourceType=PROPOSAL&resourceId=${row.original.id}`)
              }
            >
              <FileBarChart className="w-4 h-4" />
            </IconButton>
          </PermissionGuard>
          <PermissionGuard permission={PERMISSIONS.PROPOSALS_ARCHIVE}>
            <IconButton
              label="Archive Proposal"
              className="hover:text-danger"
              onClick={() => setArchiveTarget(row.original)}
            >
              <Archive className="w-4 h-4" />
            </IconButton>
          </PermissionGuard>
        </div>
      ),
    },
  ];

  const items = data?.data || [];
  const pagination = data?.pagination || { page: 1, limit: 20, total: 0, totalPages: 1 };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Loan Proposals"
        subtitle={`${pagination.total} active proposal record(s)`}
        breadcrumbs={[{ label: 'Overview', to: '/dashboard' }, { label: 'Loan Proposals' }]}
        actions={
          <>
            <PermissionGuard permission={PERMISSIONS.REPORTS_EXPORT}>
              <Button variant="secondary" onClick={() => handleExport('XLSX')}>
                <Download className="w-4 h-4" />
                Export XLSX
              </Button>
              <Button variant="secondary" onClick={() => handleExport('CSV')}>
                Export CSV
              </Button>
            </PermissionGuard>
            <PermissionGuard permission={PERMISSIONS.PROPOSALS_CREATE}>
              <Link to="/proposals/new">
                <Button>
                  <Plus className="w-4 h-4" />
                  Create Proposal
                </Button>
              </Link>
            </PermissionGuard>
          </>
        }
      />

      <div className="space-y-3">
        <div className="flex flex-col md:flex-row gap-2.5 items-stretch md:items-center justify-between">
          <div className="flex-1 max-w-md">
            <Input
              value={filters.search}
              onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
              placeholder="Search by Proposal ID, borrower name, mobile, reference..."
            />
          </div>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" onClick={() => setShowFilters((v) => !v)}>
              <Filter className="w-3.5 h-3.5" />
              {showFilters ? 'Hide Filters' : 'Filters'}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                setFilters({
                  search: '',
                  status: '',
                  loanTypeId: '',
                  bankId: '',
                  fromDate: '',
                  toDate: '',
                  minAmount: '',
                  maxAmount: '',
                  docCompletion: '',
                  page: 1,
                  limit: 20,
                  sortBy: 'updatedAt',
                  sortOrder: 'desc',
                })
              }
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Clear
            </Button>
          </div>
        </div>

        {showFilters && (
          <div className="bg-surface border border-line rounded-[8px] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <Select
              label="Proposal Status"
              placeholder="All Statuses"
              value={filters.status}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
              options={statuses.map((s) => ({ value: s.label, label: s.label }))}
            />
            <Select
              label="Nature of Loan"
              placeholder="All Loan Types"
              value={filters.loanTypeId}
              onChange={(e) => setFilters((f) => ({ ...f, loanTypeId: e.target.value, page: 1 }))}
              options={loanTypes.map((l) => ({ value: l._id, label: l.label }))}
            />
            <Select
              label="Bank"
              placeholder="All Banks"
              value={filters.bankId}
              onChange={(e) => setFilters((f) => ({ ...f, bankId: e.target.value, page: 1 }))}
              options={banks.map((b) => ({ value: b._id, label: b.label }))}
            />
            <Select
              label="Document Completion"
              placeholder="All"
              value={filters.docCompletion}
              onChange={(e) => setFilters((f) => ({ ...f, docCompletion: e.target.value, page: 1 }))}
              options={[
                { value: 'PENDING', label: 'Pending / Not Provided' },
                { value: 'COMPLETE', label: 'All Checklist Items Provided' },
              ]}
            />
            <Input
              label="From Date"
              type="date"
              value={filters.fromDate}
              onChange={(e) => setFilters((f) => ({ ...f, fromDate: e.target.value, page: 1 }))}
            />
            <Input
              label="To Date"
              type="date"
              value={filters.toDate}
              onChange={(e) => setFilters((f) => ({ ...f, toDate: e.target.value, page: 1 }))}
            />
            <Input
              label="Min Loan Amount (INR)"
              value={filters.minAmount}
              onChange={(e) => setFilters((f) => ({ ...f, minAmount: e.target.value, page: 1 }))}
            />
            <Input
              label="Max Loan Amount (INR)"
              value={filters.maxAmount}
              onChange={(e) => setFilters((f) => ({ ...f, maxAmount: e.target.value, page: 1 }))}
            />
          </div>
        )}
      </div>

      {error ? (
        <ErrorState message={extractApiError(error)} onRetry={refetch} />
      ) : (
        <DataTable
          data={items}
          columns={columns}
          isLoading={isLoading}
          sortBy={filters.sortBy}
          sortOrder={filters.sortOrder}
          onSortChange={(sortBy, sortOrder) => setFilters((f) => ({ ...f, sortBy, sortOrder }))}
          onRowClick={(row) => navigate(`/proposals/${row.id}`)}
          emptyState={
            <EmptyState
              title="No loan proposals found"
              description="Create a new loan proposal or adjust your filters."
              action={
                hasPermission(PERMISSIONS.PROPOSALS_CREATE) && (
                  <Link to="/proposals/new">
                    <Button size="sm">Create Loan Proposal</Button>
                  </Link>
                )
              }
            />
          }
        />
      )}

      <Pagination
        page={pagination.page}
        totalPages={pagination.totalPages}
        total={pagination.total}
        limit={pagination.limit}
        onPageChange={(page) => setFilters((f) => ({ ...f, page }))}
      />

      <ConfirmationDialog
        open={Boolean(archiveTarget)}
        onClose={() => setArchiveTarget(null)}
        loading={archiveMut.isPending}
        requireReason
        reasonLabel="Archival Reason"
        title="Archive Loan Proposal"
        message={`Archive ${archiveTarget?.proposalNumber}? Linked master properties will NOT be deleted.`}
        confirmLabel="Archive Proposal"
        onConfirm={(reason) => archiveMut.mutate({ id: archiveTarget.id, reason })}
      />
    </div>
  );
}

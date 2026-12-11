import { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Download,
  LayoutGrid,
  Table as TableIcon,
  Filter,
  RotateCcw,
  Eye,
  Pencil,
  Archive,
  FileBarChart,
} from 'lucide-react';
import { propertiesApi } from '../../services/properties.api.js';
import { mastersApi, reportsApi } from '../../services/masters.api.js';
import { extractApiError } from '../../services/apiClient.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { PERMISSIONS, TRANSACTION_TYPE_OPTIONS } from '../../constants/index.js';
import { PageHeader, PermissionGuard } from '../../components/shared/PageHeader.jsx';
import { Button, IconButton } from '../../components/ui/Button.jsx';
import { Input, Select } from '../../components/ui/FormControls.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { StatusBadge } from '../../components/ui/StatusBadge.jsx';
import { ConfirmationDialog } from '../../components/ui/Dialog.jsx';
import { EmptyState, ErrorState } from '../../components/ui/FeedbackStates.jsx';
import { formatDate, formatINR } from '../../utils/format.js';

export function PropertyListPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPermission } = useAuth();

  const [viewMode, setViewMode] = useState('table');
  const [showFilters, setShowFilters] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState(null);

  const [filters, setFilters] = useState({
    search: '',
    ownerName: '',
    propertyNumber: '',
    mobile: '',
    surveyNumber: '',
    stateId: '',
    districtId: '',
    mandalId: '',
    villageId: '',
    propertyTypeId: '',
    landUseId: '',
    transactionType: '',
    minMarketValue: '',
    maxMarketValue: '',
    linkedStatus: '',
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
    queryKey: ['properties', cleanParams],
    queryFn: () => propertiesApi.list(cleanParams),
  });

  const { data: states = [] } = useQuery({
    queryKey: ['locations', 'STATE'],
    queryFn: () => mastersApi.listLocations({ level: 'STATE' }),
  });
  const { data: districts = [] } = useQuery({
    queryKey: ['locations', 'DISTRICT', filters.stateId],
    queryFn: () => mastersApi.listLocations({ level: 'DISTRICT', parentId: filters.stateId }),
    enabled: Boolean(filters.stateId),
  });
  const { data: mandals = [] } = useQuery({
    queryKey: ['locations', 'MANDAL', filters.districtId],
    queryFn: () => mastersApi.listLocations({ level: 'MANDAL', parentId: filters.districtId }),
    enabled: Boolean(filters.districtId),
  });
  const { data: villages = [] } = useQuery({
    queryKey: ['locations', 'VILLAGE', filters.mandalId],
    queryFn: () => mastersApi.listLocations({ level: 'VILLAGE', parentId: filters.mandalId }),
    enabled: Boolean(filters.mandalId),
  });
  const { data: propTypes = [] } = useQuery({
    queryKey: ['masters', 'PROPERTY_TYPE'],
    queryFn: () => mastersApi.listByCategory('PROPERTY_TYPE'),
  });
  const { data: landUses = [] } = useQuery({
    queryKey: ['masters', 'LAND_USE'],
    queryFn: () => mastersApi.listByCategory('LAND_USE'),
  });

  const archiveMut = useMutation({
    mutationFn: ({ id, reason }) => propertiesApi.archive(id, reason),
    onSuccess: () => {
      toast.success('Property archived.');
      setArchiveTarget(null);
      queryClient.invalidateQueries({ queryKey: ['properties'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
    },
    onError: (err) => toast.error(extractApiError(err, 'Unable to archive property.')),
  });

  const handleExport = async (format) => {
    try {
      const res = await reportsApi.exportFile({ type: 'PROPERTIES', format });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `RPRG_Properties.${format.toLowerCase()}`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Exported property register (${format}).`);
    } catch (err) {
      toast.error(extractApiError(err, 'Export failed.'));
    }
  };

  const resetFilters = () => {
    setFilters({
      search: '',
      ownerName: '',
      propertyNumber: '',
      mobile: '',
      surveyNumber: '',
      stateId: '',
      districtId: '',
      mandalId: '',
      villageId: '',
      propertyTypeId: '',
      landUseId: '',
      transactionType: '',
      minMarketValue: '',
      maxMarketValue: '',
      linkedStatus: '',
      page: 1,
      limit: 20,
      sortBy: 'updatedAt',
      sortOrder: 'desc',
    });
  };

  const columns = [
    {
      accessorKey: 'propertyNumber',
      header: 'Property ID',
      meta: { sortKey: 'propertyNumber' },
      cell: ({ row }) => (
        <Link
          to={`/properties/${row.original.id}`}
          className="font-medium text-ink-primary hover:text-accent hover:underline whitespace-nowrap tabular-nums"
          onClick={(e) => e.stopPropagation()}
        >
          {row.original.propertyNumber}
        </Link>
      ),
    },
    {
      id: 'description',
      header: 'Property Description',
      cell: ({ row }) => (
        <div className="max-w-[220px]">
          <p className="truncate">{row.original.description || '—'}</p>
          {row.original.recordStatus === 'DRAFT' && <StatusBadge status="DRAFT" />}
        </div>
      ),
    },
    {
      id: 'owners',
      header: 'Owner Name',
      cell: ({ row }) =>
        (row.original.owners || []).map((o) => o.partyId?.name).filter(Boolean).join(', ') || '—',
    },
    {
      id: 'survey',
      header: 'Sy. No.',
      cell: ({ row }) =>
        (row.original.parcels || []).map((p) => p.surveyNumber).filter(Boolean).join(', ') || '—',
    },
    {
      id: 'village',
      header: 'Village',
      cell: ({ row }) => row.original.parcels?.[0]?.villageName || '—',
    },
    {
      id: 'mandal',
      header: 'Mandal/Taluq',
      cell: ({ row }) => row.original.parcels?.[0]?.mandalName || '—',
    },
    {
      id: 'district',
      header: 'District',
      cell: ({ row }) => row.original.parcels?.[0]?.districtName || '—',
    },
    {
      id: 'extent',
      header: 'Extent',
      cell: ({ row }) => {
        const p = row.original.parcels?.[0];
        return p?.extent ? (
          <span className="tabular-nums whitespace-nowrap">
            {p.extent} {p.extentUnit}
          </span>
        ) : (
          '—'
        );
      },
    },
    {
      id: 'marketValue',
      header: 'Recorded Market Value',
      meta: { sortKey: 'valuations.marketValue.amount' },
      cell: ({ row }) => (
        <span className="tabular-nums whitespace-nowrap">
          {formatINR(row.original.valuations?.marketValue?.amount)}
        </span>
      ),
    },
    {
      id: 'linkedCount',
      header: 'Linked Proposals',
      cell: ({ row }) => (
        <span className="tabular-nums">{row.original.linkedProposalCount ?? 0}</span>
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
          <IconButton
            label="View Property"
            onClick={() => navigate(`/properties/${row.original.id}`)}
          >
            <Eye className="w-4 h-4" />
          </IconButton>
          <PermissionGuard permission={PERMISSIONS.PROPERTIES_UPDATE}>
            <IconButton
              label="Edit Property"
              onClick={() => navigate(`/properties/${row.original.id}/edit`)}
            >
              <Pencil className="w-4 h-4" />
            </IconButton>
          </PermissionGuard>
          <PermissionGuard permission={PERMISSIONS.REPORTS_GENERATE}>
            <IconButton
              label="Generate Report"
              onClick={() =>
                navigate(`/reports/new?resourceType=PROPERTY&resourceId=${row.original.id}`)
              }
            >
              <FileBarChart className="w-4 h-4" />
            </IconButton>
          </PermissionGuard>
          <PermissionGuard permission={PERMISSIONS.PROPERTIES_ARCHIVE}>
            <IconButton
              label="Archive Property"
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
        title="Properties"
        subtitle={`${pagination.total} registered master property record(s)`}
        breadcrumbs={[{ label: 'Overview', to: '/dashboard' }, { label: 'Properties' }]}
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
            <PermissionGuard permission={PERMISSIONS.PROPERTIES_CREATE}>
              <Link to="/properties/new">
                <Button>
                  <Plus className="w-4 h-4" />
                  Register Property
                </Button>
              </Link>
            </PermissionGuard>
          </>
        }
      />

      {/* Search & Toolbar */}
      <div className="space-y-3">
        <div className="flex flex-col md:flex-row gap-2.5 items-stretch md:items-center justify-between">
          <div className="flex-1 max-w-md">
            <Input
              value={filters.search}
              onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
              placeholder="Search by Property ID, owner, mobile, survey no., village..."
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setShowFilters((v) => !v)}
            >
              <Filter className="w-3.5 h-3.5" />
              {showFilters ? 'Hide Filters' : 'Advanced Filters'}
            </Button>
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              <RotateCcw className="w-3.5 h-3.5" />
              Clear
            </Button>
            <div className="flex border border-line rounded-[6px] overflow-hidden">
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-label="Table view"
                className={`p-1.5 transition-colors duration-[150ms] ${viewMode === 'table' ? 'bg-primary-btn text-primary-btn-text' : 'bg-surface text-ink-secondary hover:bg-surface-hover'}`}
              >
                <TableIcon className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                aria-label="Gallery view"
                className={`p-1.5 transition-colors duration-[150ms] ${viewMode === 'cards' ? 'bg-primary-btn text-primary-btn-text' : 'bg-surface text-ink-secondary hover:bg-surface-hover'}`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {showFilters && (
          <div className="bg-surface border border-line rounded-[8px] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <Input
              label="Owner Name"
              value={filters.ownerName}
              onChange={(e) => setFilters((f) => ({ ...f, ownerName: e.target.value, page: 1 }))}
            />
            <Input
              label="Property ID"
              value={filters.propertyNumber}
              onChange={(e) => setFilters((f) => ({ ...f, propertyNumber: e.target.value, page: 1 }))}
            />
            <Input
              label="Mobile Number"
              value={filters.mobile}
              onChange={(e) => setFilters((f) => ({ ...f, mobile: e.target.value, page: 1 }))}
            />
            <Input
              label="Survey No."
              value={filters.surveyNumber}
              onChange={(e) => setFilters((f) => ({ ...f, surveyNumber: e.target.value, page: 1 }))}
            />
            <Select
              label="State"
              placeholder="All States"
              value={filters.stateId}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  stateId: e.target.value,
                  districtId: '',
                  mandalId: '',
                  villageId: '',
                  page: 1,
                }))
              }
              options={states.map((s) => ({ value: s._id, label: s.name }))}
            />
            <Select
              label="District"
              placeholder="All Districts"
              disabled={!filters.stateId}
              value={filters.districtId}
              onChange={(e) =>
                setFilters((f) => ({
                  ...f,
                  districtId: e.target.value,
                  mandalId: '',
                  villageId: '',
                  page: 1,
                }))
              }
              options={districts.map((d) => ({ value: d._id, label: d.name }))}
            />
            <Select
              label="Mandal/Taluq"
              placeholder="All Mandals"
              disabled={!filters.districtId}
              value={filters.mandalId}
              onChange={(e) =>
                setFilters((f) => ({ ...f, mandalId: e.target.value, villageId: '', page: 1 }))
              }
              options={mandals.map((m) => ({ value: m._id, label: m.name }))}
            />
            <Select
              label="Village"
              placeholder="All Villages"
              disabled={!filters.mandalId}
              value={filters.villageId}
              onChange={(e) => setFilters((f) => ({ ...f, villageId: e.target.value, page: 1 }))}
              options={villages.map((v) => ({ value: v._id, label: v.name }))}
            />
            <Select
              label="Property Type"
              placeholder="All Types"
              value={filters.propertyTypeId}
              onChange={(e) => setFilters((f) => ({ ...f, propertyTypeId: e.target.value, page: 1 }))}
              options={propTypes.map((p) => ({ value: p._id, label: p.label }))}
            />
            <Select
              label="Land Use / Zone"
              placeholder="All Land Uses"
              value={filters.landUseId}
              onChange={(e) => setFilters((f) => ({ ...f, landUseId: e.target.value, page: 1 }))}
              options={landUses.map((l) => ({ value: l._id, label: l.label }))}
            />
            <Select
              label="Transaction Type"
              placeholder="All"
              value={filters.transactionType}
              onChange={(e) => setFilters((f) => ({ ...f, transactionType: e.target.value, page: 1 }))}
              options={TRANSACTION_TYPE_OPTIONS}
            />
            <Select
              label="Proposal Association"
              placeholder="All"
              value={filters.linkedStatus}
              onChange={(e) => setFilters((f) => ({ ...f, linkedStatus: e.target.value, page: 1 }))}
              options={[
                { value: 'LINKED', label: 'Linked to Proposals' },
                { value: 'UNLINKED', label: 'Unlinked Properties' },
              ]}
            />
          </div>
        )}
      </div>

      {error ? (
        <ErrorState message={extractApiError(error)} onRetry={refetch} />
      ) : viewMode === 'table' ? (
        <DataTable
          data={items}
          columns={columns}
          isLoading={isLoading}
          sortBy={filters.sortBy}
          sortOrder={filters.sortOrder}
          onSortChange={(sortBy, sortOrder) => setFilters((f) => ({ ...f, sortBy, sortOrder }))}
          onRowClick={(row) => navigate(`/properties/${row.id}`)}
          emptyState={
            <EmptyState
              title="No properties match your criteria"
              description="Register a new master property record or adjust your search filters."
              action={
                hasPermission(PERMISSIONS.PROPERTIES_CREATE) && (
                  <Link to="/properties/new">
                    <Button size="sm">Register Property</Button>
                  </Link>
                )
              }
            />
          }
        />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((pr) => (
            <Link
              key={pr.id}
              to={`/properties/${pr.id}`}
              className="bg-surface border border-line rounded-xl p-5 hover:border-line-strong transition-colors space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-accent">{pr.propertyNumber}</span>
                <span className="text-xs text-ink-muted tabular-nums">
                  {pr.linkedProposalCount ?? 0} linked
                </span>
              </div>
              <p className="text-sm font-medium text-ink-primary line-clamp-1">
                {pr.description || 'Property Record'}
              </p>
              <p className="text-xs text-ink-secondary">
                Owners: {(pr.owners || []).map((o) => o.partyId?.name).filter(Boolean).join(', ') || '—'}
              </p>
              <p className="text-xs text-ink-secondary">
                Sy. {(pr.parcels || []).map((p) => p.surveyNumber).filter(Boolean).join(', ') || '—'} ·{' '}
                {pr.parcels?.[0]?.villageName || pr.landmark || '—'}
              </p>
              <p className="text-sm font-semibold text-ink-primary tabular-nums pt-1">
                Market Value: {formatINR(pr.valuations?.marketValue?.amount)}
              </p>
            </Link>
          ))}
        </div>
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
        title="Archive Property Record"
        message={`Archive ${archiveTarget?.propertyNumber}? Note: Properties linked to active loan proposals cannot be archived until active links are resolved.`}
        confirmLabel="Archive Property"
        onConfirm={(reason) => archiveMut.mutate({ id: archiveTarget.id, reason })}
      />
    </div>
  );
}

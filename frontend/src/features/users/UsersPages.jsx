import { useState, useEffect } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Shield, Power, KeyRound, LogOut, Pencil } from 'lucide-react';
import { adminApi } from '../../services/masters.api.js';
import { extractApiError } from '../../services/apiClient.js';
import { useToast } from '../../context/ToastContext.jsx';
import { PERMISSIONS, ROLES } from '../../constants/index.js';
import { PageHeader, PermissionGuard } from '../../components/shared/PageHeader.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input, Select } from '../../components/ui/FormControls.jsx';
import { DataTable } from '../../components/ui/DataTable.jsx';
import { Pagination } from '../../components/ui/Pagination.jsx';
import { StatusBadge } from '../../components/ui/StatusBadge.jsx';
import { ValidationFeedback } from '../../components/ui/ValidationFeedback.jsx';
import { LoadingSkeleton, ErrorState } from '../../components/ui/FeedbackStates.jsx';
import { formatDate, formatRole } from '../../utils/format.js';
import { validateIndianMobile } from '../../utils/indianValidators.js';

export function UsersListPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [role, setRole] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ['users', search, role, page],
    queryFn: () => adminApi.listUsers({ search, role: role || undefined, page, limit: 20 }),
  });

  const { data: roles = [] } = useQuery({
    queryKey: ['roles'],
    queryFn: adminApi.listRoles,
  });

  const columns = [
    {
      accessorKey: 'fullName',
      header: 'Employee Name',
      cell: ({ row }) => (
        <Link
          to={`/users/${row.original.id}`}
          className="font-medium text-ink-primary hover:text-accent hover:underline"
          onClick={(e) => e.stopPropagation()}
        >
          {row.original.fullName}
        </Link>
      ),
    },
    { accessorKey: 'email', header: 'Email' },
    { accessorKey: 'mobile', header: 'Mobile', cell: ({ row }) => row.original.mobile || '—' },
    {
      accessorKey: 'role',
      header: 'Role',
      cell: ({ row }) => (
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-surface-hover dark:bg-white/[0.06] text-[12px] font-normal text-ink-secondary whitespace-nowrap">
          {formatRole(row.original.role)}
        </span>
      ),
    },
    {
      accessorKey: 'isActive',
      header: 'Account Status',
      cell: ({ row }) => (
        <StatusBadge
          status={row.original.isActive ? 'YES' : 'NO'}
          labelOverride={row.original.isActive ? 'Active' : 'Disabled'}
        />
      ),
    },
    {
      accessorKey: 'mfaEnrolled',
      header: 'MFA Status',
      cell: ({ row }) => (
        <StatusBadge
          status={row.original.mfaEnrolled ? 'YES' : 'PENDING'}
          labelOverride={row.original.mfaEnrolled ? 'Enrolled' : 'Pending'}
        />
      ),
    },
    {
      accessorKey: 'lastLoginAt',
      header: 'Last Login',
      cell: ({ row }) => (
        <span className="text-[12px] text-ink-muted tabular-nums">
          {formatDate(row.original.lastLoginAt, { includeTime: true })}
        </span>
      ),
    },
    {
      accessorKey: 'createdAt',
      header: 'Created',
      cell: ({ row }) => (
        <span className="text-[12px] text-ink-muted tabular-nums">
          {formatDate(row.original.createdAt)}
        </span>
      ),
    },
  ];

  const items = data?.data || [];
  const pagination = data?.pagination || { page: 1, limit: 20, total: 0, totalPages: 1 };

  return (
    <div className="space-y-6">
      <PageHeader
        title="User Management"
        subtitle="Manage RPRG Law Firm employees, roles, MFA status, and active sessions."
        breadcrumbs={[{ label: 'Overview', to: '/dashboard' }, { label: 'Users' }]}
        actions={
          <PermissionGuard permission={PERMISSIONS.USERS_CREATE}>
            <Link to="/users/new">
              <Button>
                <Plus className="w-4 h-4" />
                Add Employee
              </Button>
            </Link>
          </PermissionGuard>
        }
      />

      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="flex-1 max-w-md">
          <Input
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search by employee name, email, or mobile..."
          />
        </div>
        <div className="sm:w-52">
          <Select
            placeholder="All Roles"
            value={role}
            onChange={(e) => {
              setRole(e.target.value);
              setPage(1);
            }}
            options={[
              { value: ROLES.SUPER_ADMIN, label: 'Super Admin' },
              { value: ROLES.EDITOR, label: 'Editor' },
              { value: ROLES.VIEWER, label: 'Viewer' },
            ]}
          />
        </div>
      </div>

      {error ? (
        <ErrorState message={extractApiError(error)} onRetry={refetch} />
      ) : (
        <DataTable
          data={items}
          columns={columns}
          isLoading={isLoading}
          onRowClick={(u) => navigate(`/users/${u.id}`)}
        />
      )}

      <Pagination
        page={pagination.page}
        totalPages={pagination.totalPages}
        total={pagination.total}
        limit={pagination.limit}
        onPageChange={setPage}
      />

      {/* Read-Only Permission Matrix */}
      <div className="bg-surface border border-line rounded-xl p-6 space-y-3">
        <h2 className="text-base font-semibold flex items-center gap-2">
          <Shield className="w-4 h-4 text-accent" />
          Role &amp; Permission Matrix (Provisional Configuration)
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {roles.map((r) => (
            <div key={r._id} className="p-4 rounded-xl bg-surface-secondary border border-line space-y-2">
              <p className="text-sm font-semibold text-ink-primary">{r.displayName}</p>
              <p className="text-xs text-ink-secondary">{r.description}</p>
              <div className="flex flex-wrap gap-1 pt-1">
                {(r.permissions || []).map((p) => (
                  <span
                    key={p}
                    className="px-2 py-0.5 rounded-[4px] bg-surface border border-line text-[12px] font-mono text-ink-secondary"
                  >
                    {p}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function UserFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    mobile: '',
    role: ROLES.VIEWER,
    branchCode: 'HYD-HQ',
    isActive: true,
    temporaryPassword: '',
  });

  const { data: existing, isLoading } = useQuery({
    queryKey: ['user', id],
    queryFn: () => adminApi.getUser(id),
    enabled: isEdit,
  });

  useEffect(() => {
    if (existing) {
      setForm({
        fullName: existing.fullName || '',
        email: existing.email || '',
        mobile: existing.mobile || '',
        role: existing.role || ROLES.VIEWER,
        branchCode: existing.branchCode || 'HYD-HQ',
        isActive: Boolean(existing.isActive),
        temporaryPassword: '',
      });
    }
  }, [existing]);

  const mobileValidation = validateIndianMobile(form.mobile);

  const saveMut = useMutation({
    mutationFn: () => {
      const cleanMobile = mobileValidation.normalized || form.mobile;
      if (isEdit) {
        return adminApi.updateUser(id, {
          fullName: form.fullName,
          mobile: cleanMobile,
          role: form.role,
          branchCode: form.branchCode,
          isActive: form.isActive,
        });
      }
      return adminApi.createUser({ ...form, mobile: cleanMobile });
    },
    onSuccess: (saved) => {
      toast.success(isEdit ? 'Employee updated.' : 'Employee account created.');
      queryClient.invalidateQueries({ queryKey: ['users'] });
      queryClient.invalidateQueries({ queryKey: ['user', id] });
      navigate(`/users/${saved.id}`);
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  if (isEdit && isLoading) return <LoadingSkeleton rows={6} />;

  return (
    <div className="space-y-6 max-w-2xl">
      <PageHeader
        title={isEdit ? `Edit Employee: ${existing?.fullName || ''}` : 'Add Employee Account'}
        breadcrumbs={[
          { label: 'Users', to: '/users' },
          { label: isEdit ? existing?.fullName || 'Edit' : 'New Employee' },
        ]}
      />

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (form.mobile && !mobileValidation.valid) {
            toast.error(mobileValidation.message);
            return;
          }
          saveMut.mutate();
        }}
        className="bg-surface border border-line rounded-xl p-6 space-y-4"
      >
        <Input
          label="Full Name"
          required
          value={form.fullName}
          onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
        />
        <Input
          label="Email Address"
          type="email"
          required
          disabled={isEdit}
          value={form.email}
          onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
        />
        <div>
          <Input
            label="Mobile Number"
            value={form.mobile}
            onChange={(e) => setForm((f) => ({ ...f, mobile: e.target.value }))}
            onBlur={() => {
              if (form.mobile && mobileValidation.valid && mobileValidation.normalized) {
                setForm((f) => ({ ...f, mobile: mobileValidation.normalized }));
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
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Select
            label="Role"
            value={form.role}
            onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
            options={[
              { value: ROLES.SUPER_ADMIN, label: 'Super Admin' },
              { value: ROLES.EDITOR, label: 'Editor' },
              { value: ROLES.VIEWER, label: 'Viewer' },
            ]}
          />
          <Select
            label="Account Status"
            value={String(form.isActive)}
            onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.value === 'true' }))}
            options={[
              { value: 'true', label: 'Active' },
              { value: 'false', label: 'Disabled' },
            ]}
          />
        </div>
        {!isEdit && (
          <Input
            label="Temporary Password (Optional — leave blank to send activation email)"
            type="password"
            value={form.temporaryPassword}
            onChange={(e) => setForm((f) => ({ ...f, temporaryPassword: e.target.value }))}
            hint="If provided, employee must still complete mandatory MFA enrollment on first sign-in."
          />
        )}
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="secondary" onClick={() => navigate(-1)}>Cancel</Button>
          <Button type="submit" loading={saveMut.isPending}>
            {isEdit ? 'Save Changes' : 'Create Employee'}
          </Button>
        </div>
      </form>
    </div>
  );
}

export function UserDetailPage() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const toast = useToast();

  const { data: emp, isLoading, error, refetch } = useQuery({
    queryKey: ['user', id],
    queryFn: () => adminApi.getUser(id),
  });

  const actionMut = useMutation({
    mutationFn: async (type) => {
      if (type === 'toggle') {
        return emp.isActive ? adminApi.deactivateUser(id) : adminApi.activateUser(id);
      }
      if (type === 'revoke') return adminApi.revokeSessions(id);
      if (type === 'resetMfa') return adminApi.resetMfa(id);
    },
    onSuccess: () => {
      toast.success('Employee security action completed.');
      queryClient.invalidateQueries({ queryKey: ['user', id] });
      queryClient.invalidateQueries({ queryKey: ['users'] });
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  if (isLoading) return <LoadingSkeleton rows={6} />;
  if (error || !emp) return <ErrorState message={extractApiError(error)} onRetry={refetch} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={emp.fullName}
        subtitle={`${emp.email} · ${formatRole(emp.role)}`}
        breadcrumbs={[{ label: 'Users', to: '/users' }, { label: emp.fullName }]}
        actions={
          <PermissionGuard permission={PERMISSIONS.USERS_UPDATE}>
            <Link to={`/users/${id}/edit`}>
              <Button>
                <Pencil className="w-4 h-4" />
                Edit Employee
              </Button>
            </Link>
          </PermissionGuard>
        }
      />

      <div className="bg-surface border border-line rounded-xl p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
          <div>
            <span className="text-xs text-ink-muted block">Role</span>
            <span className="inline-flex items-center px-2.5 py-0.5 mt-1 rounded-full bg-surface-hover dark:bg-white/[0.06] text-[12px] font-normal text-ink-secondary">
              {formatRole(emp.role)}
            </span>
          </div>
          <div>
            <span className="text-xs text-ink-muted block">Account Status</span>
            <StatusBadge
              status={emp.isActive ? 'YES' : 'NO'}
              labelOverride={emp.isActive ? 'Active' : 'Disabled'}
            />
          </div>
          <div>
            <span className="text-xs text-ink-muted block">MFA Status</span>
            <StatusBadge
              status={emp.mfaEnrolled ? 'YES' : 'PENDING'}
              labelOverride={emp.mfaEnrolled ? 'Enrolled' : 'Pending'}
            />
          </div>
          <div>
            <span className="text-xs text-ink-muted block">Last Login</span>
            <span className="tabular-nums">{formatDate(emp.lastLoginAt, { includeTime: true })}</span>
          </div>
        </div>

        <PermissionGuard permission={PERMISSIONS.USERS_UPDATE}>
          <div className="flex flex-wrap gap-3 pt-4 border-t border-line">
            <Button variant="secondary" size="sm" onClick={() => actionMut.mutate('toggle')}>
              <Power className="w-4 h-4" />
              {emp.isActive ? 'Deactivate Account' : 'Activate Account'}
            </Button>
            <Button variant="secondary" size="sm" onClick={() => actionMut.mutate('revoke')}>
              <LogOut className="w-4 h-4" />
              Revoke Active Sessions
            </Button>
            <Button variant="secondary" size="sm" onClick={() => actionMut.mutate('resetMfa')}>
              <KeyRound className="w-4 h-4" />
              Reset MFA Enrollment
            </Button>
          </div>
        </PermissionGuard>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Power } from 'lucide-react';
import { mastersApi } from '../../services/masters.api.js';
import { extractApiError } from '../../services/apiClient.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { PERMISSIONS } from '../../constants/index.js';
import { PageHeader, PermissionGuard } from '../../components/shared/PageHeader.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input, Select } from '../../components/ui/FormControls.jsx';
import { Dialog } from '../../components/ui/Dialog.jsx';
import { StatusBadge } from '../../components/ui/StatusBadge.jsx';

const CATEGORIES = [
  { key: 'LOCATIONS', label: 'Geographic Locations (State > District > Mandal > Village)' },
  { key: 'BANK', label: 'Banks & Financial Institutions' },
  { key: 'LOAN_TYPE', label: 'Nature of Loan Categories' },
  { key: 'BORROWER_TYPE', label: 'Borrower Types' },
  { key: 'PROPERTY_TYPE', label: 'Property Types' },
  { key: 'LAND_USE', label: 'Land Use / Zone Categories' },
  { key: 'DOCUMENT_CATEGORY', label: 'Document Checklist Categories' },
  { key: 'PROPOSAL_STATUS', label: 'Proposal Internal Statuses' },
];

export function MasterDataPage() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canManage = hasPermission(PERMISSIONS.MASTERS_MANAGE);

  const [category, setCategory] = useState('LOCATIONS');
  const [search, setSearch] = useState('');
  const [addOpen, setAddOpen] = useState(false);

  const [newCode, setNewCode] = useState('');
  const [newLabel, setNewLabel] = useState('');
  const [newSortOrder, setNewSortOrder] = useState(0);

  // Location management state
  const [locLevel, setLocLevel] = useState('DISTRICT');
  const [locName, setLocName] = useState('');
  const [parentStateId, setParentStateId] = useState('');
  const [parentDistrictId, setParentDistrictId] = useState('');
  const [parentMandalId, setParentMandalId] = useState('');

  const { data: masterItems = [] } = useQuery({
    queryKey: ['masters-admin', category, search],
    queryFn: () => mastersApi.listByCategory(category, { includeInactive: true, search }),
    enabled: category !== 'LOCATIONS',
  });

  const { data: allLocations = [] } = useQuery({
    queryKey: ['locations-admin'],
    queryFn: () => mastersApi.listLocations({ includeInactive: true }),
    enabled: category === 'LOCATIONS',
  });

  const createMasterMut = useMutation({
    mutationFn: () =>
      mastersApi.create(category, {
        code: newCode,
        label: newLabel,
        sortOrder: Number(newSortOrder) || 0,
      }),
    onSuccess: () => {
      toast.success('Master value added.');
      setAddOpen(false);
      setNewCode('');
      setNewLabel('');
      queryClient.invalidateQueries({ queryKey: ['masters-admin'] });
      queryClient.invalidateQueries({ queryKey: ['masters'] });
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  const toggleMasterMut = useMutation({
    mutationFn: ({ id, isActive }) => mastersApi.update(category, id, { isActive }),
    onSuccess: () => {
      toast.success('Master value updated.');
      queryClient.invalidateQueries({ queryKey: ['masters-admin'] });
      queryClient.invalidateQueries({ queryKey: ['masters'] });
    },
  });

  const createLocationMut = useMutation({
    mutationFn: () => {
      const parentId =
        locLevel === 'STATE'
          ? null
          : locLevel === 'DISTRICT'
            ? parentStateId
            : locLevel === 'MANDAL'
              ? parentDistrictId
              : parentMandalId;
      return mastersApi.createLocation({ level: locLevel, name: locName, parentId });
    },
    onSuccess: () => {
      toast.success('Location added.');
      setAddOpen(false);
      setLocName('');
      queryClient.invalidateQueries({ queryKey: ['locations-admin'] });
      queryClient.invalidateQueries({ queryKey: ['locations'] });
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  const toggleLocMut = useMutation({
    mutationFn: ({ id, isActive }) => mastersApi.updateLocation(id, { isActive }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['locations-admin'] });
      queryClient.invalidateQueries({ queryKey: ['locations'] });
    },
  });

  const states = allLocations.filter((l) => l.level === 'STATE');
  const districts = allLocations.filter((l) => l.level === 'DISTRICT' && (!parentStateId || l.stateId === parentStateId));
  const mandals = allLocations.filter((l) => l.level === 'MANDAL' && (!parentDistrictId || l.districtId === parentDistrictId));

  const filteredLocations = allLocations.filter(
    (l) => !search || l.name.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Master Data Administration"
        subtitle="Manage reference lists and hierarchical geographic master records (sample Telangana dataset for development)."
        breadcrumbs={[{ label: 'Overview', to: '/dashboard' }, { label: 'Master Data' }]}
        actions={
          <PermissionGuard permission={PERMISSIONS.MASTERS_MANAGE}>
            <Button onClick={() => setAddOpen(true)}>
              <Plus className="w-4 h-4" />
              {category === 'LOCATIONS' ? 'Add Location' : 'Add Master Value'}
            </Button>
          </PermissionGuard>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        <div className="bg-surface border border-line rounded-xl p-3 space-y-1">
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setCategory(c.key)}
              className={`w-full text-left px-3 py-2 rounded-lg text-xs font-medium transition-colors duration-[150ms] ${
                category === c.key
                  ? 'bg-accent/10 text-accent dark:bg-surface-selected dark:text-ink-primary'
                  : 'text-ink-secondary hover:text-ink-primary hover:bg-surface-hover'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="lg:col-span-3 space-y-4">
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search items..."
          />

          <div className="bg-surface border border-line rounded-[8px] overflow-x-auto">
            {category === 'LOCATIONS' ? (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-divider text-[12px] font-medium text-ink-muted">
                    <th className="px-4 py-3">Level</th>
                    <th className="px-4 py-3">Name</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider text-[14px]">
                  {filteredLocations.map((loc) => (
                    <tr key={loc._id} className="hover:bg-surface-hover/50 transition-colors">
                      <td className="px-4 py-3 text-xs font-medium text-ink-secondary">{loc.level}</td>
                      <td className="px-4 py-3">
                        {loc.name}
                        {loc.isSampleDataset && (
                          <span className="ml-2 text-[11px] px-2 py-0.5 rounded-full bg-surface-hover dark:bg-white/[0.06] text-ink-muted">
                            Sample Dataset
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          status={loc.isActive ? 'YES' : 'NO'}
                          labelOverride={loc.isActive ? 'Active' : 'Inactive'}
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canManage && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => toggleLocMut.mutate({ id: loc._id, isActive: !loc.isActive })}
                          >
                            <Power className="w-3.5 h-3.5" />
                            {loc.isActive ? 'Deactivate' : 'Activate'}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-divider text-[12px] font-medium text-ink-muted">
                    <th className="px-4 py-3">Code</th>
                    <th className="px-4 py-3">Label</th>
                    <th className="px-4 py-3">Order</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider text-[14px]">
                  {masterItems.map((m) => (
                    <tr key={m._id} className="hover:bg-surface-hover/50 transition-colors">
                      <td className="px-4 py-3 font-mono text-xs text-ink-secondary">{m.code}</td>
                      <td className="px-4 py-3">{m.label}</td>
                      <td className="px-4 py-3 tabular-nums text-ink-secondary">{m.sortOrder}</td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          status={m.isActive ? 'YES' : 'NO'}
                          labelOverride={m.isActive ? 'Active' : 'Inactive'}
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {canManage && (
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => toggleMasterMut.mutate({ id: m._id, isActive: !m.isActive })}
                          >
                            <Power className="w-3.5 h-3.5" />
                            {m.isActive ? 'Deactivate' : 'Activate'}
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      <Dialog
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title={category === 'LOCATIONS' ? 'Add Geographic Location' : `Add ${category} Value`}
      >
        {category === 'LOCATIONS' ? (
          <div className="space-y-4">
            <Select
              label="Location Level"
              value={locLevel}
              onChange={(e) => setLocLevel(e.target.value)}
              options={[
                { value: 'STATE', label: 'State' },
                { value: 'DISTRICT', label: 'District' },
                { value: 'MANDAL', label: 'Mandal / Taluq' },
                { value: 'VILLAGE', label: 'Village' },
              ]}
            />
            {locLevel !== 'STATE' && (
              <Select
                label="State"
                placeholder="Select State"
                value={parentStateId}
                onChange={(e) => {
                  setParentStateId(e.target.value);
                  setParentDistrictId('');
                  setParentMandalId('');
                }}
                options={states.map((s) => ({ value: s._id, label: s.name }))}
              />
            )}
            {(locLevel === 'MANDAL' || locLevel === 'VILLAGE') && (
              <Select
                label="District"
                placeholder="Select District"
                value={parentDistrictId}
                onChange={(e) => {
                  setParentDistrictId(e.target.value);
                  setParentMandalId('');
                }}
                options={districts.map((d) => ({ value: d._id, label: d.name }))}
              />
            )}
            {locLevel === 'VILLAGE' && (
              <Select
                label="Mandal / Taluq"
                placeholder="Select Mandal"
                value={parentMandalId}
                onChange={(e) => setParentMandalId(e.target.value)}
                options={mandals.map((m) => ({ value: m._id, label: m.name }))}
              />
            )}
            <Input
              label="Location Name"
              required
              value={locName}
              onChange={(e) => setLocName(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button
                loading={createLocationMut.isPending}
                disabled={!locName.trim()}
                onClick={() => createLocationMut.mutate()}
              >
                Save Location
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <Input
              label="Code"
              required
              value={newCode}
              onChange={(e) => setNewCode(e.target.value.toUpperCase())}
              placeholder="e.g. HDFC_BANK"
            />
            <Input
              label="Display Label"
              required
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              placeholder="e.g. HDFC Bank Ltd."
            />
            <Input
              label="Sort Order"
              type="number"
              value={newSortOrder}
              onChange={(e) => setNewSortOrder(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setAddOpen(false)}>Cancel</Button>
              <Button
                loading={createMasterMut.isPending}
                disabled={!newCode.trim() || !newLabel.trim()}
                onClick={() => createMasterMut.mutate()}
              >
                Save Value
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  );
}

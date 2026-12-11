import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, ShieldCheck } from 'lucide-react';
import { searchApi, mastersApi } from '../../services/masters.api.js';
import { proposalsApi } from '../../services/proposals.api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { PERMISSIONS } from '../../constants/index.js';
import { PageHeader, PermissionGuard } from '../../components/shared/PageHeader.jsx';
import { Input, Select } from '../../components/ui/FormControls.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState, LoadingSkeleton } from '../../components/ui/FeedbackStates.jsx';
import { formatINR } from '../../utils/format.js';

export function GlobalSearchPage() {
  const [params, setParams] = useSearchParams();
  const { hasPermission } = useAuth();

  const [query, setQuery] = useState(params.get('q') || '');
  const [type, setType] = useState('ALL');
  const [stateId, setStateId] = useState('');
  const [districtId, setDistrictId] = useState('');
  const [mandalId, setMandalId] = useState('');
  const [villageId, setVillageId] = useState('');

  const [panInput, setPanInput] = useState('');
  const [panResults, setPanResults] = useState(null);
  const [panError, setPanError] = useState('');

  useEffect(() => {
    const q = params.get('q');
    if (q !== null) setQuery(q);
  }, [params]);

  const { data: states = [] } = useQuery({
    queryKey: ['locations', 'STATE'],
    queryFn: () => mastersApi.listLocations({ level: 'STATE' }),
  });
  const { data: districts = [] } = useQuery({
    queryKey: ['locations', 'DISTRICT', stateId],
    queryFn: () => mastersApi.listLocations({ level: 'DISTRICT', parentId: stateId }),
    enabled: Boolean(stateId),
  });
  const { data: mandals = [] } = useQuery({
    queryKey: ['locations', 'MANDAL', districtId],
    queryFn: () => mastersApi.listLocations({ level: 'MANDAL', parentId: districtId }),
    enabled: Boolean(districtId),
  });
  const { data: villages = [] } = useQuery({
    queryKey: ['locations', 'VILLAGE', mandalId],
    queryFn: () => mastersApi.listLocations({ level: 'VILLAGE', parentId: mandalId }),
    enabled: Boolean(mandalId),
  });

  const { data, isFetching, refetch } = useQuery({
    queryKey: ['global-search', query, type, stateId, districtId, mandalId, villageId],
    queryFn: () =>
      searchApi.search({
        query,
        type,
        stateId: stateId || null,
        districtId: districtId || null,
        mandalId: mandalId || null,
        villageId: villageId || null,
        limit: 30,
      }),
    enabled: Boolean(query.trim() || stateId || districtId || mandalId || villageId),
  });

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (query.trim()) {
      setParams({ q: query.trim() });
    }
    refetch();
  };

  const handlePanSearch = async (e) => {
    e.preventDefault();
    setPanError('');
    try {
      const res = await proposalsApi.searchPan(panInput);
      setPanResults(res);
    } catch (err) {
      setPanError(err?.response?.data?.error?.message || 'PAN search failed.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Global Smart Search"
        subtitle="Search across borrower names (including Indian spelling variants like Reddy / Reddi), owners, mobile numbers, survey numbers, and record IDs."
        breadcrumbs={[{ label: 'Overview', to: '/dashboard' }, { label: 'Global Search' }]}
      />

      <form onSubmit={handleSearchSubmit} className="bg-surface border border-line rounded-[8px] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex-1">
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter borrower name, owner name, mobile, survey no. (125/2A), or RPRG/LP/... / RPRG/PD/..."
            />
          </div>
          <div className="sm:w-44">
            <Select
              value={type}
              onChange={(e) => setType(e.target.value)}
              options={[
                { value: 'ALL', label: 'All Modules' },
                { value: 'PROPOSALS', label: 'Loan Proposals' },
                { value: 'PROPERTIES', label: 'Properties' },
              ]}
            />
          </div>
          <Button type="submit">
            <Search className="w-4 h-4" />
            Search
          </Button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t border-line">
          <Select
            label="State"
            placeholder="Any State"
            value={stateId}
            onChange={(e) => {
              setStateId(e.target.value);
              setDistrictId('');
              setMandalId('');
              setVillageId('');
            }}
            options={states.map((s) => ({ value: s._id, label: s.name }))}
          />
          <Select
            label="District"
            placeholder="Any District"
            disabled={!stateId}
            value={districtId}
            onChange={(e) => {
              setDistrictId(e.target.value);
              setMandalId('');
              setVillageId('');
            }}
            options={districts.map((d) => ({ value: d._id, label: d.name }))}
          />
          <Select
            label="Mandal/Taluq"
            placeholder="Any Mandal"
            disabled={!districtId}
            value={mandalId}
            onChange={(e) => {
              setMandalId(e.target.value);
              setVillageId('');
            }}
            options={mandals.map((m) => ({ value: m._id, label: m.name }))}
          />
          <Select
            label="Village"
            placeholder="Any Village"
            disabled={!mandalId}
            value={villageId}
            onChange={(e) => setVillageId(e.target.value)}
            options={villages.map((v) => ({ value: v._id, label: v.name }))}
          />
        </div>
      </form>

      <PermissionGuard permission={PERMISSIONS.KYC_SEARCH_PAN}>
        <form onSubmit={handlePanSearch} className="bg-surface border border-line rounded-[8px] p-5 space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
            <ShieldCheck className="w-4 h-4 text-accent" />
            Authorized Exact PAN Search (HMAC Blind Index)
          </div>
          <div className="flex flex-col sm:flex-row gap-3 max-w-lg">
            <Input
              value={panInput}
              onChange={(e) => setPanInput(e.target.value.toUpperCase())}
              placeholder="Enter exact 10-character PAN"
              maxLength={10}
            />
            <Button type="submit" variant="secondary">
              Search PAN
            </Button>
          </div>
          {panError && <p className="text-xs text-danger">{panError}</p>}
          {panResults && (
            <div className="text-xs space-y-1 pt-2">
              {panResults.length === 0 ? (
                <p className="text-ink-muted">No matching proposals for this PAN.</p>
              ) : (
                panResults.map((p) => (
                  <Link
                    key={p.id}
                    to={`/proposals/${p.id}`}
                    className="block p-2.5 rounded-lg bg-surface-secondary hover:border-accent border border-line"
                  >
                    <strong className="text-accent">{p.proposalNumber}</strong> — {p.borrowerPartyId?.name}
                  </Link>
                ))
              )}
            </div>
          )}
        </form>
      </PermissionGuard>

      {isFetching ? (
        <LoadingSkeleton rows={5} />
      ) : data ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {hasPermission(PERMISSIONS.PROPOSALS_READ) && (
            <div className="bg-surface border border-line rounded-[8px] p-5 space-y-3">
              <h2 className="text-[16px] font-medium">
                Loan Proposals ({data.proposals?.length || 0})
              </h2>
              {data.proposals?.length === 0 ? (
                <p className="text-xs text-ink-muted">No matching loan proposals.</p>
              ) : (
                <div className="divide-y divide-divider">
                  {data.proposals.map((p) => (
                    <Link
                      key={p.id}
                      to={`/proposals/${p.id}`}
                      className="py-3 block hover:bg-surface-hover px-2 rounded-[6px] transition-colors"
                    >
                      <div className="flex justify-between">
                        <span className="text-sm font-medium text-ink-primary">{p.proposalNumber}</span>
                        <span className="text-sm font-medium tabular-nums">
                          {formatINR(p.requestedLoanAmount)}
                        </span>
                      </div>
                      <p className="text-xs text-ink-secondary">
                        {p.borrowerPartyId?.name || 'Draft'} · {p.borrowerPartyId?.mobile || ''} · {p.status}
                      </p>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}

          {hasPermission(PERMISSIONS.PROPERTIES_READ) && (
            <div className="bg-surface border border-line rounded-[8px] p-5 space-y-3">
              <h2 className="text-[16px] font-medium">
                Properties ({data.properties?.length || 0})
              </h2>
              {data.properties?.length === 0 ? (
                <p className="text-xs text-ink-muted">No matching properties.</p>
              ) : (
                <div className="divide-y divide-line">
                  {data.properties.map((pr) => (
                    <Link
                      key={pr.id}
                      to={`/properties/${pr.id}`}
                      className="py-3 block hover:bg-surface-secondary px-2 rounded-lg"
                    >
                      <div className="flex justify-between">
                        <span className="text-sm font-semibold text-accent">{pr.propertyNumber}</span>
                        <span className="text-sm font-medium tabular-nums">
                          {formatINR(pr.valuations?.marketValue?.amount)}
                        </span>
                      </div>
                      <p className="text-xs text-ink-secondary">
                        {(pr.owners || []).map((o) => o.partyId?.name).filter(Boolean).join(', ')} · Sy.{' '}
                        {(pr.parcels || []).map((x) => x.surveyNumber).filter(Boolean).join(', ')} ·{' '}
                        {pr.parcels?.[0]?.villageName || pr.landmark}
                      </p>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      ) : (
        <EmptyState
          icon={Search}
          title="Enter search terms or location filters"
          description="Search by name, mobile number, survey number, or record reference."
        />
      )}
    </div>
  );
}

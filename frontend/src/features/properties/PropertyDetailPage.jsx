import { useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Pencil,
  FileBarChart,
  Printer,
  Archive,
  Link2,
} from 'lucide-react';
import { propertiesApi } from '../../services/properties.api.js';
import { mastersApi, mediaApi } from '../../services/masters.api.js';
import { proposalsApi } from '../../services/proposals.api.js';
import { extractApiError } from '../../services/apiClient.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { PERMISSIONS } from '../../constants/index.js';
import { PageHeader, PermissionGuard } from '../../components/shared/PageHeader.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { StatusBadge } from '../../components/ui/StatusBadge.jsx';
import { Dialog, ConfirmationDialog } from '../../components/ui/Dialog.jsx';
import { LoadingSkeleton, ErrorState } from '../../components/ui/FeedbackStates.jsx';
import { MapPicker } from '../../components/shared/MapPicker.jsx';
import { FileUploader } from '../../components/shared/FileUploader.jsx';
import { MediaGallery, DocumentTable } from '../../components/shared/MediaGallery.jsx';
import { VersionComparison, AuditTimeline } from '../../components/shared/VersionComparison.jsx';
import { Select } from '../../components/ui/FormControls.jsx';
import { formatDate, formatINR } from '../../utils/format.js';

const TABS = [
  'Overview',
  'Owners & Reference',
  'Land & Survey Details',
  'Title & Legal Information',
  'Valuation',
  'Map & Location',
  'Media Gallery',
  'Documents',
  'Linked Proposals',
  'Reports',
  'Version History',
  'Activity',
];

export function PropertyDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPermission } = useAuth();

  const [activeTab, setActiveTab] = useState('Overview');
  const [printOpen, setPrintOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [selectedProposalId, setSelectedProposalId] = useState('');

  const { data: property, isLoading, error, refetch } = useQuery({
    queryKey: ['property', id],
    queryFn: () => propertiesApi.get(id),
  });

  const { data: media = [], refetch: refetchMedia } = useQuery({
    queryKey: ['property-media', id],
    queryFn: () => propertiesApi.media(id),
    enabled: activeTab === 'Media Gallery' || activeTab === 'Overview',
  });

  const { data: documents = [], refetch: refetchDocs } = useQuery({
    queryKey: ['property-docs', id],
    queryFn: () => propertiesApi.documents(id),
    enabled: activeTab === 'Documents' || activeTab === 'Overview',
  });

  const { data: docCategories = [] } = useQuery({
    queryKey: ['masters', 'DOCUMENT_CATEGORY'],
    queryFn: () => mastersApi.listByCategory('DOCUMENT_CATEGORY'),
    enabled: activeTab === 'Documents',
  });

  const { data: versions = [] } = useQuery({
    queryKey: ['property-versions', id],
    queryFn: () => propertiesApi.versions(id),
    enabled: activeTab === 'Version History',
  });

  const { data: activity = [] } = useQuery({
    queryKey: ['property-activity', id],
    queryFn: () => propertiesApi.activity(id),
    enabled: activeTab === 'Activity',
  });

  const { data: reports = [] } = useQuery({
    queryKey: ['property-reports', id],
    queryFn: () => propertiesApi.reports(id),
    enabled: activeTab === 'Reports',
  });

  const { data: allProposalsResp } = useQuery({
    queryKey: ['proposals-for-link'],
    queryFn: () => proposalsApi.list({ limit: 100 }),
    enabled: linkOpen,
  });

  const locMut = useMutation({
    mutationFn: ({ latitude, longitude }) =>
      propertiesApi.updateLocation(id, { latitude, longitude, expectedVersion: property.version }),
    onSuccess: () => {
      toast.success('Property geographic coordinates saved.');
      queryClient.invalidateQueries({ queryKey: ['property', id] });
    },
    onError: (err) => toast.error(extractApiError(err, 'Unable to update coordinates.')),
  });

  const linkMut = useMutation({
    mutationFn: (proposalId) => proposalsApi.linkProperty(proposalId, { propertyId: id }),
    onSuccess: () => {
      toast.success('Linked property to loan proposal.');
      setLinkOpen(false);
      queryClient.invalidateQueries({ queryKey: ['property', id] });
    },
    onError: (err) => toast.error(extractApiError(err, 'Failed to link proposal.')),
  });

  const archiveMut = useMutation({
    mutationFn: (reason) => propertiesApi.archive(id, reason),
    onSuccess: () => {
      toast.success('Property archived.');
      navigate('/properties');
    },
    onError: (err) => toast.error(extractApiError(err, 'Unable to archive property.')),
  });

  if (isLoading) return <LoadingSkeleton rows={10} />;
  if (error || !property) return <ErrorState message={extractApiError(error)} onRetry={refetch} />;

  const primaryParcel = property.parcels?.[0] || {};
  const locationSummary =
    [primaryParcel.villageName, primaryParcel.mandalName, primaryParcel.districtName, primaryParcel.stateName]
      .filter(Boolean)
      .join(', ') || property.landmark || 'Location not specified';

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${property.propertyNumber}${property.description ? ` — ${property.description}` : ''}`}
        subtitle={`${locationSummary} · Version v${property.version} · Updated ${formatDate(property.updatedAt)}`}
        breadcrumbs={[
          { label: 'Overview', to: '/dashboard' },
          { label: 'Properties', to: '/properties' },
          { label: property.propertyNumber },
        ]}
        actions={
          <>
            <Button variant="secondary" onClick={() => setPrintOpen(true)}>
              <Printer className="w-4 h-4" />
              Original Form View
            </Button>
            <PermissionGuard permission={PERMISSIONS.PROPERTIES_LINK}>
              <Button variant="secondary" onClick={() => setLinkOpen(true)}>
                <Link2 className="w-4 h-4" />
                Link to Proposal
              </Button>
            </PermissionGuard>
            <PermissionGuard permission={PERMISSIONS.REPORTS_GENERATE}>
              <Link to={`/reports/new?resourceType=PROPERTY&resourceId=${id}`}>
                <Button variant="secondary">
                  <FileBarChart className="w-4 h-4" />
                  Generate Report
                </Button>
              </Link>
            </PermissionGuard>
            <PermissionGuard permission={PERMISSIONS.PROPERTIES_UPDATE}>
              <Link to={`/properties/${id}/edit`}>
                <Button>
                  <Pencil className="w-4 h-4" />
                  Edit Property
                </Button>
              </Link>
            </PermissionGuard>
            <PermissionGuard permission={PERMISSIONS.PROPERTIES_ARCHIVE}>
              <Button variant="ghost" onClick={() => setArchiveOpen(true)}>
                <Archive className="w-4 h-4 text-danger" />
              </Button>
            </PermissionGuard>
          </>
        }
      />

      {/* Summary Bar */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="bg-surface border border-line rounded-xl p-4">
          <p className="text-xs text-ink-muted">Record Status</p>
          <div className="mt-1">
            <StatusBadge status={property.recordStatus} />
          </div>
        </div>
        <div className="bg-surface border border-line rounded-xl p-4">
          <p className="text-xs text-ink-muted">Owner Rate</p>
          <p className="text-base font-semibold tabular-nums mt-1">
            {formatINR(property.valuations?.ownerRate?.amount)}
          </p>
        </div>
        <div className="bg-surface border border-line rounded-xl p-4">
          <p className="text-xs text-ink-muted">Card Value</p>
          <p className="text-base font-semibold tabular-nums mt-1">
            {formatINR(property.valuations?.cardValue?.amount)}
          </p>
        </div>
        <div className="bg-surface border border-line rounded-xl p-4">
          <p className="text-xs text-ink-muted">Market Value</p>
          <p className="text-base font-semibold tabular-nums mt-1">
            {formatINR(property.valuations?.marketValue?.amount)}
          </p>
        </div>
        <div className="bg-surface border border-line rounded-xl p-4">
          <p className="text-xs text-ink-muted">Linked Proposals</p>
          <p className="text-base font-semibold tabular-nums mt-1">
            {property.linkedProposalCount ?? 0}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-line overflow-x-auto">
        <div className="flex gap-1 min-w-max" role="tablist">
          {TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              onClick={() => setActiveTab(tab)}
              className={`px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                activeTab === tab
                  ? 'border-accent text-accent dark:border-primary-btn dark:text-ink-primary'
                  : 'border-transparent text-ink-secondary hover:text-ink-primary'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'Overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-surface border border-line rounded-xl p-6 space-y-3">
            <h3 className="text-base font-semibold">Property Record Summary</h3>
            <dl className="divide-y divide-line text-sm">
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-ink-secondary">Property ID</dt>
                <dd className="font-medium tabular-nums">{property.propertyNumber}</dd>
              </div>
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-ink-secondary">Date</dt>
                <dd className="tabular-nums">{formatDate(property.propertyDate)}</dd>
              </div>
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-ink-secondary">Property Type</dt>
                <dd>{property.propertyTypeLabel || '—'}</dd>
              </div>
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-ink-secondary">Sale / Dev. / Others</dt>
                <dd>
                  {property.transactionType || '—'}
                  {property.transactionOtherDetails ? ` (${property.transactionOtherDetails})` : ''}
                </dd>
              </div>
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-ink-secondary">Nature of Land use / zone</dt>
                <dd>{property.landUseLabel || property.landUseNotes || '—'}</dd>
              </div>
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-ink-secondary">Land Mark Of Property</dt>
                <dd>{property.landmark || '—'}</dd>
              </div>
            </dl>
          </div>

          <div className="bg-surface border border-line rounded-xl p-6 space-y-3">
            <h3 className="text-base font-semibold">Legal Flags &amp; General Notes</h3>
            <div className="flex flex-wrap gap-4 text-sm">
              <div>
                <span className="text-xs text-ink-muted block mb-1">Any Third Party Agreements</span>
                <StatusBadge status={property.thirdPartyAgreements?.status} />
              </div>
              <div>
                <span className="text-xs text-ink-muted block mb-1">Court Cases</span>
                <StatusBadge status={property.courtCases?.status} />
              </div>
              <div>
                <span className="text-xs text-ink-muted block mb-1">Any Other Issues</span>
                <StatusBadge status={property.otherIssuesStatus} />
              </div>
            </div>
            <div className="pt-2">
              <p className="text-xs text-ink-muted mb-1">Title</p>
              <p className="text-sm whitespace-pre-wrap">{property.titleDetails || 'Not provided'}</p>
            </div>
            <div className="pt-2">
              <p className="text-xs text-ink-muted mb-1">General Notes</p>
              <p className="text-sm whitespace-pre-wrap">{property.generalNotes || 'Not provided'}</p>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'Owners & Reference' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-surface border border-line rounded-xl p-6 space-y-3">
            <h3 className="text-base font-semibold">Property Owners ({property.owners?.length || 0})</h3>
            {(property.owners || []).map((o, i) => (
              <div key={i} className="p-3.5 rounded-xl bg-surface-secondary border border-line text-sm space-y-1">
                <p className="font-semibold">{o.partyId?.name || '—'}</p>
                <p className="text-xs text-ink-secondary">
                  {o.partyId?.mobile || 'No mobile'} · {o.partyId?.email || 'No email'}
                </p>
                <p className="text-xs text-ink-secondary">{o.partyId?.fullAddressText || 'No address'}</p>
                {o.ownershipShare && (
                  <p className="text-xs text-ink-muted">Share: {o.ownershipShare}</p>
                )}
              </div>
            ))}
          </div>

          <div className="bg-surface border border-line rounded-xl p-6 space-y-3">
            <h3 className="text-base font-semibold">Reference Details</h3>
            {property.referencePartyId ? (
              <div className="p-3.5 rounded-xl bg-surface-secondary border border-line text-sm space-y-1">
                <p className="font-semibold">{property.referencePartyId.name}</p>
                <p className="text-xs text-ink-secondary">
                  {property.referencePartyId.mobile || 'No mobile'} · {property.referencePartyId.email || 'No email'}
                </p>
                <p className="text-xs text-ink-secondary">{property.referencePartyId.fullAddressText || 'No address'}</p>
              </div>
            ) : (
              <p className="text-sm text-ink-muted">No reference contact recorded.</p>
            )}
          </div>
        </div>
      )}

      {activeTab === 'Land & Survey Details' && (
        <div className="bg-surface border border-line rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-line bg-surface-secondary text-xs font-semibold text-ink-secondary">
                <th className="p-3">Property Details</th>
                <th className="p-3">Extent</th>
                <th className="p-3">Sy. No.</th>
                <th className="p-3">Village</th>
                <th className="p-3">Mandal/Taluq</th>
                <th className="p-3">District</th>
                <th className="p-3">State</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line text-sm">
              {(property.parcels || []).map((p, idx) => (
                <tr key={idx}>
                  <td className="p-3">{p.propertyDetails || '—'}</td>
                  <td className="p-3 tabular-nums">{p.extent ? `${p.extent} ${p.extentUnit}` : '—'}</td>
                  <td className="p-3 font-medium">{p.surveyNumber || '—'}</td>
                  <td className="p-3">{p.villageName || '—'}</td>
                  <td className="p-3">{p.mandalName || '—'}</td>
                  <td className="p-3">{p.districtName || '—'}</td>
                  <td className="p-3">{p.stateName || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {activeTab === 'Title & Legal Information' && (
        <div className="bg-surface border border-line rounded-xl p-6 space-y-5">
          <div>
            <h3 className="text-sm font-semibold text-ink-secondary mb-1">Title Information</h3>
            <p className="text-sm whitespace-pre-wrap">{property.titleDetails || 'Not provided'}</p>
          </div>
          <div>
            <h3 className="text-sm font-semibold text-ink-secondary mb-1">Any Third Party Agreements</h3>
            <StatusBadge status={property.thirdPartyAgreements?.status} />
            {(property.thirdPartyAgreements?.entries || []).map((e, i) => (
              <div key={i} className="mt-2 p-3 rounded-lg bg-surface-secondary border border-line text-xs">
                <strong>{e.otherPartyName}</strong> ({e.referenceNumber}) — {e.agreementDescription}
              </div>
            ))}
          </div>
          <div>
            <h3 className="text-sm font-semibold text-ink-secondary mb-1">Court Cases</h3>
            <StatusBadge status={property.courtCases?.status} />
            {(property.courtCases?.entries || []).map((e, i) => (
              <div key={i} className="mt-2 p-3 rounded-lg bg-surface-secondary border border-line text-xs">
                <strong>{e.caseNumber}</strong> · {e.courtName} ({e.recordedCaseStatus}) — {e.caseDescription}
              </div>
            ))}
          </div>
          <div>
            <h3 className="text-sm font-semibold text-ink-secondary mb-1">Any Other Issues</h3>
            <StatusBadge status={property.otherIssuesStatus} />
            <p className="text-sm mt-1 whitespace-pre-wrap">{property.otherIssues || 'None recorded'}</p>
          </div>
        </div>
      )}

      {activeTab === 'Valuation' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[
            { key: 'ownerRate', title: 'Owner Rate' },
            { key: 'cardValue', title: 'Card Value', note: 'Client-defined value; confirm intended basis.' },
            { key: 'marketValue', title: 'Market Value' },
          ].map(({ key, title, note }) => {
            const v = property.valuations?.[key] || {};
            return (
              <div key={key} className="bg-surface border border-line rounded-xl p-5 space-y-2">
                <p className="text-xs font-semibold text-ink-secondary uppercase">{title}</p>
                <p className="text-2xl font-semibold tabular-nums">{formatINR(v.amount)}</p>
                <p className="text-xs text-ink-muted">
                  Basis: {v.basis} {v.unit ? `(${v.unit})` : ''}
                </p>
                {v.sourceRemarks && <p className="text-xs text-ink-secondary">{v.sourceRemarks}</p>}
                {note && <p className="text-[12px] text-ink-muted">{note}</p>}
              </div>
            );
          })}
        </div>
      )}

      {activeTab === 'Map & Location' && (
        <div className="bg-surface border border-line rounded-xl p-6 space-y-4">
          <h3 className="text-base font-semibold">Property Location &amp; Landmark</h3>
          <p className="text-sm text-ink-secondary">
            <strong>Land Mark Of Property:</strong> {property.landmark || 'Not provided'}
          </p>
          <MapPicker
            latitude={property.location?.coordinates?.[1] ?? null}
            longitude={property.location?.coordinates?.[0] ?? null}
            landmark={property.landmark}
            readOnly={!hasPermission(PERMISSIONS.PROPERTIES_UPDATE)}
            onConfirm={({ latitude, longitude }) => locMut.mutate({ latitude, longitude })}
          />
        </div>
      )}

      {activeTab === 'Media Gallery' && (
        <div className="space-y-5">
          <PermissionGuard permission={PERMISSIONS.MEDIA_UPLOAD}>
            <FileUploader
              resourceType="PROPERTY"
              resourceId={id}
              allowedKinds={['IMAGE', 'VIDEO']}
              onComplete={refetchMedia}
            />
          </PermissionGuard>
          <MediaGallery
            items={media}
            canArchive={hasPermission(PERMISSIONS.MEDIA_ARCHIVE)}
            onArchive={async (mediaId) => {
              await mediaApi.archiveMedia(mediaId);
              toast.success('Media archived.');
              refetchMedia();
            }}
          />
        </div>
      )}

      {activeTab === 'Documents' && (
        <div className="space-y-5">
          <PermissionGuard permission={PERMISSIONS.DOCUMENTS_UPLOAD}>
            <FileUploader
              resourceType="PROPERTY"
              resourceId={id}
              allowedKinds={['DOCUMENT']}
              documentCategories={docCategories}
              onComplete={refetchDocs}
            />
          </PermissionGuard>
          <DocumentTable
            items={documents}
            canArchive={hasPermission(PERMISSIONS.DOCUMENTS_ARCHIVE)}
            onArchive={async (docId) => {
              await mediaApi.archiveDocument(docId);
              toast.success('Document archived.');
              refetchDocs();
            }}
          />
        </div>
      )}

      {activeTab === 'Linked Proposals' && (
        <div className="bg-surface border border-line rounded-xl p-6 space-y-3">
          <h3 className="text-base font-semibold">
            Loan Proposals Linked to {property.propertyNumber}
          </h3>
          {(property.linkedProposals || []).length === 0 ? (
            <p className="text-sm text-ink-muted">No loan proposals are currently linked to this property.</p>
          ) : (
            <div className="divide-y divide-line">
              {property.linkedProposals.map((lp) => (
                <Link
                  key={lp.linkId}
                  to={`/proposals/${lp.proposal.id}`}
                  className="py-3 flex items-center justify-between hover:bg-surface-secondary px-2 rounded-lg"
                >
                  <div>
                    <p className="text-sm font-semibold text-accent">{lp.proposal.proposalNumber}</p>
                    <p className="text-xs text-ink-secondary">
                      {lp.proposal.borrowerPartyId?.name || 'Borrower'} · {lp.proposal.status}
                    </p>
                  </div>
                  <div className="text-right text-sm font-medium tabular-nums">
                    {formatINR(lp.proposal.requestedLoanAmount)}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'Reports' && (
        <div className="bg-surface border border-line rounded-xl p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold">Issued Report Snapshots</h3>
            <PermissionGuard permission={PERMISSIONS.REPORTS_GENERATE}>
              <Link to={`/reports/new?resourceType=PROPERTY&resourceId=${id}`}>
                <Button size="sm">New Report</Button>
              </Link>
            </PermissionGuard>
          </div>
          {reports.length === 0 ? (
            <p className="text-sm text-ink-muted">No reports generated for this property yet.</p>
          ) : (
            <div className="divide-y divide-line">
              {reports.map((r) => (
                <Link
                  key={r._id}
                  to={`/reports/${r._id}`}
                  className="py-3 flex items-center justify-between hover:bg-surface-secondary px-2 rounded-lg"
                >
                  <div>
                    <p className="text-sm font-semibold text-accent">{r.reportNumber}</p>
                    <p className="text-xs text-ink-secondary">
                      {r.templateName} · {r.format} · {r.language.toUpperCase()}
                    </p>
                  </div>
                  <StatusBadge status={r.status} />
                </Link>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'Version History' && <VersionComparison versions={versions} />}
      {activeTab === 'Activity' && <AuditTimeline events={activity} />}

      {/* Original Property Detail Form View Modal */}
      <Dialog
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title="Original Property Detail Form View"
        description="Matches the RPRG Property Detail landscape sheet layout."
        maxWidth="max-w-5xl"
      >
        <div className="space-y-4">
          <div className="p-5 bg-gray-200 text-black text-xs overflow-x-auto rounded-[8px]">
            <div className="bg-white border border-gray-300 shadow-sm p-6 space-y-2">
              <div className="flex justify-between items-center mb-1">
                <span className="w-[28%] text-[11px] text-gray-600">{property.propertyNumber}</span>
                <span className="w-[44%] text-center text-[14px] font-bold tracking-wide">
                  RPRG LAW FIRM
                </span>
                <span className="w-[28%] text-right font-semibold">
                  Date :{' '}
                  <span className="inline-block min-w-[110px] border-b border-black font-normal text-left px-1">
                    {formatDate(property.propertyDate)}
                  </span>
                </span>
              </div>

              <div className="grid grid-cols-2 border border-black">
                <div className="p-2 border-r-[3px] border-double border-black space-y-1">
                  <div className="font-semibold">Owner / Contact No. / Email ID / Address</div>
                  {[
                    property.owners?.[0]?.partyId?.name || '',
                    property.owners?.[0]?.partyId?.mobile || '',
                    property.owners?.[0]?.partyId?.email || '',
                    property.owners?.[0]?.partyId?.fullAddressText || '',
                  ].map((line, i) => (
                    <div key={i} className="border-b border-black min-h-[18px]">
                      {line}
                    </div>
                  ))}
                </div>
                <div className="p-2 space-y-1">
                  <div className="font-semibold">Reference Name / Contact No. / Email ID / Address</div>
                  {[
                    property.referencePartyId?.name || '',
                    property.referencePartyId?.mobile || '',
                    property.referencePartyId?.email || '',
                    property.referencePartyId?.fullAddressText || '',
                  ].map((line, i) => (
                    <div key={i} className="border-b border-black min-h-[18px]">
                      {line}
                    </div>
                  ))}
                </div>
              </div>

              <table className="w-full border-collapse border border-black table-fixed">
                <colgroup>
                  <col className="w-[22%]" />
                  <col className="w-[15%]" />
                  <col className="w-[14%]" />
                  <col className="w-[17%]" />
                  <col className="w-[16%]" />
                  <col className="w-[16%]" />
                </colgroup>
                <thead>
                  <tr>
                    <th className="border border-black p-1.5 text-center font-semibold">Property Details</th>
                    <th className="border border-black p-1.5 text-center font-semibold">Extent</th>
                    <th className="border border-black p-1.5 text-center font-semibold">Sy. No.</th>
                    <th className="border border-black p-1.5 text-center font-semibold">Village</th>
                    <th className="border border-black p-1.5 text-center font-semibold">Mandal/Taluq</th>
                    <th className="border border-black p-1.5 text-center font-semibold">District</th>
                  </tr>
                </thead>
                <tbody>
                  {(property.parcels?.length ? property.parcels : [{}]).map((p, i) => (
                    <tr key={i}>
                      <td className="border border-black p-1.5 h-7">{p.propertyDetails || ''}</td>
                      <td className="border border-black p-1.5">
                        {p.extent ? `${p.extent} ${p.extentUnit}` : ''}
                      </td>
                      <td className="border border-black p-1.5">{p.surveyNumber || ''}</td>
                      <td className="border border-black p-1.5">{p.villageName || ''}</td>
                      <td className="border border-black p-1.5">{p.mandalName || ''}</td>
                      <td className="border border-black p-1.5">{p.districtName || ''}</td>
                    </tr>
                  ))}
                  <tr>
                    <th className="border border-black p-1.5 text-center font-semibold">Title</th>
                    <td colSpan={5} className="border border-black p-1.5">
                      {property.titleDetails || ''}
                    </td>
                  </tr>
                  <tr>
                    <th className="border border-black p-1.5 text-left font-semibold">
                      Sale / Dev. / Others
                    </th>
                    <td className="border border-black p-1.5">{property.transactionType || ''}</td>
                    <td colSpan={4} rowSpan={8} className="border border-black p-2 align-top">
                      <div className="font-semibold mb-1">General Notes</div>
                      <div className="whitespace-pre-wrap">{property.generalNotes || ''}</div>
                    </td>
                  </tr>
                  <tr>
                    <th className="border border-black p-1.5 text-left font-semibold">
                      Nature of Land use / zone
                    </th>
                    <td className="border border-black p-1.5">{property.landUseLabel || ''}</td>
                  </tr>
                  <tr>
                    <th className="border border-black p-1.5 text-left font-semibold">
                      Any Third Party Agreements
                    </th>
                    <td className="border border-black p-1.5">
                      {property.thirdPartyAgreements?.status || ''}
                    </td>
                  </tr>
                  <tr>
                    <th className="border border-black p-1.5 text-left font-semibold">Court Cases</th>
                    <td className="border border-black p-1.5">{property.courtCases?.status || ''}</td>
                  </tr>
                  <tr>
                    <th className="border border-black p-1.5 text-left font-semibold">Owner Rate</th>
                    <td className="border border-black p-1.5">
                      {property.valuations?.ownerRate?.amount
                        ? formatINR(property.valuations.ownerRate.amount)
                        : ''}
                    </td>
                  </tr>
                  <tr>
                    <th className="border border-black p-1.5 text-left font-semibold">Card Value</th>
                    <td className="border border-black p-1.5">
                      {property.valuations?.cardValue?.amount
                        ? formatINR(property.valuations.cardValue.amount)
                        : ''}
                    </td>
                  </tr>
                  <tr>
                    <th className="border border-black p-1.5 text-left font-semibold">Market Value</th>
                    <td className="border border-black p-1.5">
                      {property.valuations?.marketValue?.amount
                        ? formatINR(property.valuations.marketValue.amount)
                        : ''}
                    </td>
                  </tr>
                  <tr>
                    <th className="border border-black p-1.5 text-left font-semibold">
                      Any Other Issues
                    </th>
                    <td className="border border-black p-1.5">
                      {[property.otherIssuesStatus !== 'NOT_PROVIDED' ? property.otherIssuesStatus : '', property.otherIssues]
                        .filter(Boolean)
                        .join(' — ')}
                    </td>
                  </tr>
                  <tr>
                    <td colSpan={6} className="border border-black p-1.5 font-semibold">
                      Land Mark Of Property
                      {property.landmark ? (
                        <span className="font-normal"> : {property.landmark}</span>
                      ) : null}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer className="w-4 h-4" />
              Print Sheet
            </Button>
            <Link to={`/reports/new?resourceType=PROPERTY&resourceId=${id}`}>
              <Button>Export Official PDF / Word</Button>
            </Link>
          </div>
        </div>
      </Dialog>

      {/* Link to Proposal Dialog */}
      <Dialog
        open={linkOpen}
        onClose={() => setLinkOpen(false)}
        title="Link Property to Loan Proposal"
      >
        <div className="space-y-4">
          <Select
            label="Select Loan Proposal"
            placeholder="Choose a proposal..."
            value={selectedProposalId}
            onChange={(e) => setSelectedProposalId(e.target.value)}
            options={(allProposalsResp?.data || []).map((p) => ({
              value: p.id,
              label: `${p.proposalNumber} — ${p.borrowerPartyId?.name || 'Draft'}`,
            }))}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setLinkOpen(false)}>
              Cancel
            </Button>
            <Button
              disabled={!selectedProposalId}
              loading={linkMut.isPending}
              onClick={() => linkMut.mutate(selectedProposalId)}
            >
              Link Proposal
            </Button>
          </div>
        </div>
      </Dialog>

      <ConfirmationDialog
        open={archiveOpen}
        onClose={() => setArchiveOpen(false)}
        loading={archiveMut.isPending}
        requireReason
        reasonLabel="Archival Reason"
        title="Archive Property"
        message={`Archive ${property.propertyNumber}?`}
        confirmLabel="Archive"
        onConfirm={(reason) => archiveMut.mutate(reason)}
      />
    </div>
  );
}

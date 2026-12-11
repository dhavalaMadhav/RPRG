import { useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil, FileBarChart, Printer, Archive, Trash2, Plus } from 'lucide-react';
import { proposalsApi } from '../../services/proposals.api.js';
import { propertiesApi } from '../../services/properties.api.js';
import { mastersApi, mediaApi } from '../../services/masters.api.js';
import { extractApiError } from '../../services/apiClient.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { PERMISSIONS } from '../../constants/index.js';
import { PageHeader, PermissionGuard } from '../../components/shared/PageHeader.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { StatusBadge } from '../../components/ui/StatusBadge.jsx';
import { Dialog, ConfirmationDialog } from '../../components/ui/Dialog.jsx';
import { Select } from '../../components/ui/FormControls.jsx';
import { LoadingSkeleton, ErrorState } from '../../components/ui/FeedbackStates.jsx';
import { KYCMatrix } from '../../components/forms/KYCMatrix.jsx';
import { ITRMatrix } from '../../components/forms/ITRMatrix.jsx';
import { FileUploader } from '../../components/shared/FileUploader.jsx';
import { DocumentTable } from '../../components/shared/MediaGallery.jsx';
import { VersionComparison, AuditTimeline } from '../../components/shared/VersionComparison.jsx';
import { formatDate, formatINR } from '../../utils/format.js';

const TABS = [
  'Overview',
  'Borrower & Reference',
  'Applicants & KYC',
  'ITR & GST',
  'Loan & Financial Details',
  'Linked Properties',
  'Promoter / Borrower Details',
  'Documents',
  'Reports',
  'Version History',
  'Activity',
];

export function ProposalDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPermission } = useAuth();

  const [activeTab, setActiveTab] = useState('Overview');
  const [printOpen, setPrintOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [selectedPropertyId, setSelectedPropertyId] = useState('');

  const { data: proposal, isLoading, error, refetch } = useQuery({
    queryKey: ['proposal', id],
    queryFn: () => proposalsApi.get(id),
  });

  const { data: documents = [], refetch: refetchDocs } = useQuery({
    queryKey: ['proposal-docs', id],
    queryFn: () => proposalsApi.documents(id),
    enabled: activeTab === 'Documents',
  });

  const { data: docCategories = [] } = useQuery({
    queryKey: ['masters', 'DOCUMENT_CATEGORY'],
    queryFn: () => mastersApi.listByCategory('DOCUMENT_CATEGORY'),
    enabled: activeTab === 'Documents',
  });

  const { data: versions = [] } = useQuery({
    queryKey: ['proposal-versions', id],
    queryFn: () => proposalsApi.versions(id),
    enabled: activeTab === 'Version History',
  });

  const { data: activity = [] } = useQuery({
    queryKey: ['proposal-activity', id],
    queryFn: () => proposalsApi.activity(id),
    enabled: activeTab === 'Activity',
  });

  const { data: reports = [] } = useQuery({
    queryKey: ['proposal-reports', id],
    queryFn: () => proposalsApi.reports(id),
    enabled: activeTab === 'Reports',
  });

  const { data: allPropsResp } = useQuery({
    queryKey: ['properties-for-link'],
    queryFn: () => propertiesApi.list({ limit: 100 }),
    enabled: linkOpen,
  });

  const linkMut = useMutation({
    mutationFn: (propertyId) => proposalsApi.linkProperty(id, { propertyId }),
    onSuccess: () => {
      toast.success('Property linked to proposal.');
      setLinkOpen(false);
      queryClient.invalidateQueries({ queryKey: ['proposal', id] });
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  const unlinkMut = useMutation({
    mutationFn: (propertyId) => proposalsApi.unlinkProperty(id, propertyId),
    onSuccess: () => {
      toast.success('Property unlinked (master property record preserved).');
      queryClient.invalidateQueries({ queryKey: ['proposal', id] });
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  const archiveMut = useMutation({
    mutationFn: (reason) => proposalsApi.archive(id, reason),
    onSuccess: () => {
      toast.success('Proposal archived.');
      navigate('/proposals');
    },
    onError: (err) => toast.error(extractApiError(err)),
  });

  if (isLoading) return <LoadingSkeleton rows={10} />;
  if (error || !proposal) return <ErrorState message={extractApiError(error)} onRetry={refetch} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${proposal.proposalNumber} — ${proposal.borrowerPartyId?.name || 'Draft Proposal'}`}
        subtitle={`Status: ${proposal.status} · Version v${proposal.version} · Updated ${formatDate(proposal.updatedAt)}`}
        breadcrumbs={[
          { label: 'Overview', to: '/dashboard' },
          { label: 'Loan Proposals', to: '/proposals' },
          { label: proposal.proposalNumber },
        ]}
        actions={
          <>
            <Button variant="secondary" onClick={() => setPrintOpen(true)}>
              <Printer className="w-4 h-4" />
              Original Form View
            </Button>
            <PermissionGuard permission={PERMISSIONS.REPORTS_GENERATE}>
              <Link to={`/reports/new?resourceType=PROPOSAL&resourceId=${id}`}>
                <Button variant="secondary">
                  <FileBarChart className="w-4 h-4" />
                  Generate Report
                </Button>
              </Link>
            </PermissionGuard>
            <PermissionGuard permission={PERMISSIONS.PROPOSALS_UPDATE}>
              <Link to={`/proposals/${id}/edit`}>
                <Button>
                  <Pencil className="w-4 h-4" />
                  Edit Proposal
                </Button>
              </Link>
            </PermissionGuard>
            <PermissionGuard permission={PERMISSIONS.PROPOSALS_ARCHIVE}>
              <Button variant="ghost" onClick={() => setArchiveOpen(true)}>
                <Archive className="w-4 h-4 text-danger" />
              </Button>
            </PermissionGuard>
          </>
        }
      />

      {/* Summary Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <div className="bg-surface border border-line rounded-xl p-4">
          <p className="text-xs text-ink-muted">Internal Status</p>
          <p className="text-sm font-semibold mt-1">{proposal.status}</p>
        </div>
        <div className="bg-surface border border-line rounded-xl p-4">
          <p className="text-xs text-ink-muted">Loan Amount Required</p>
          <p className="text-base font-semibold tabular-nums mt-1">
            {formatINR(proposal.requestedLoanAmount)}
          </p>
        </div>
        <div className="bg-surface border border-line rounded-xl p-4">
          <p className="text-xs text-ink-muted">Nature of Loan</p>
          <p className="text-sm font-medium mt-1">{proposal.loanTypeLabel || '—'}</p>
        </div>
        <div className="bg-surface border border-line rounded-xl p-4">
          <p className="text-xs text-ink-muted">Bank</p>
          <p className="text-sm font-medium mt-1">{proposal.bankName || '—'}</p>
        </div>
        <div className="bg-surface border border-line rounded-xl p-4">
          <p className="text-xs text-ink-muted">Linked Properties</p>
          <p className="text-base font-semibold tabular-nums mt-1">
            {proposal.linkedPropertyCount ?? 0}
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

      {activeTab === 'Overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-surface border border-line rounded-xl p-6 space-y-3">
            <h3 className="text-base font-semibold">Proposal Summary</h3>
            <dl className="divide-y divide-line text-sm">
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-ink-secondary">Proposal ID</dt>
                <dd className="font-medium tabular-nums">{proposal.proposalNumber}</dd>
              </div>
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-ink-secondary">Proposal Date</dt>
                <dd className="tabular-nums">{formatDate(proposal.proposalDate)}</dd>
              </div>
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-ink-secondary">Borrower Type</dt>
                <dd>{proposal.borrowerTypeLabel || '—'}</dd>
              </div>
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-ink-secondary">Requested Loan Amount</dt>
                <dd className="font-semibold tabular-nums">{formatINR(proposal.requestedLoanAmount)}</dd>
              </div>
              <div className="py-2 flex justify-between gap-4">
                <dt className="text-ink-secondary">Notes</dt>
                <dd className="text-right">{proposal.notes || '—'}</dd>
              </div>
            </dl>
          </div>

          <div className="bg-surface border border-line rounded-xl p-6 space-y-3">
            <h3 className="text-base font-semibold">Checklist Summary</h3>
            {(proposal.documentChecklist || []).map((c, i) => (
              <div key={i} className="flex items-center justify-between text-sm py-1.5 border-b border-line last:border-none">
                <span>{c.categoryLabel}</span>
                <StatusBadge status={c.status} />
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'Borrower & Reference' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-surface border border-line rounded-xl p-6 space-y-2 text-sm">
            <h3 className="text-base font-semibold">Borrower Details</h3>
            <p className="font-semibold">{proposal.borrowerPartyId?.name || 'Not provided'}</p>
            <p className="text-ink-secondary">
              {proposal.borrowerPartyId?.mobile || 'No mobile'} · {proposal.borrowerPartyId?.email || 'No email'}
            </p>
            <p className="text-ink-secondary">{proposal.borrowerPartyId?.fullAddressText || 'No address'}</p>
          </div>

          <div className="bg-surface border border-line rounded-xl p-6 space-y-2 text-sm">
            <h3 className="text-base font-semibold">Reference Person</h3>
            <p className="font-semibold">{proposal.referencePartyId?.name || 'Not provided'}</p>
            <p className="text-ink-secondary">
              {proposal.referencePartyId?.mobile || 'No mobile'} · {proposal.referencePartyId?.email || 'No email'}
            </p>
            <p className="text-ink-secondary">{proposal.referencePartyId?.fullAddressText || 'No address'}</p>
          </div>
        </div>
      )}

      {activeTab === 'Applicants & KYC' && (
        <KYCMatrix
          records={proposal.kycRecords || []}
          onChange={() => {}}
          readOnly
          proposalId={id}
          canReveal={hasPermission(PERMISSIONS.KYC_REVEAL)}
        />
      )}

      {activeTab === 'ITR & GST' && (
        <div className="space-y-6">
          <ITRMatrix records={proposal.itrRecords || []} onChange={() => {}} readOnly />
          <div className="bg-surface border border-line rounded-xl p-6 space-y-3">
            <h3 className="text-base font-semibold">GST Details</h3>
            {(proposal.gstRecords || []).map((g, i) => (
              <div key={i} className="p-3 rounded-xl bg-surface-secondary border border-line text-sm grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div><span className="text-xs text-ink-muted block">Applicability</span>{g.applicability}</div>
                <div><span className="text-xs text-ink-muted block">Status</span><StatusBadge status={g.registrationStatus} /></div>
                <div><span className="text-xs text-ink-muted block">GSTIN</span>{g.gstin || '—'}</div>
                <div><span className="text-xs text-ink-muted block">Business Name</span>{g.registeredBusinessName || '—'}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeTab === 'Loan & Financial Details' && (
        <div className="bg-surface border border-line rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap gap-6 text-sm pb-3 border-b border-line">
            <div>
              <span className="text-xs text-ink-muted block">Loan Amount Required</span>
              <strong className="text-lg tabular-nums">{formatINR(proposal.requestedLoanAmount)}</strong>
            </div>
            <div>
              <span className="text-xs text-ink-muted block">Total Recorded Existing Loans</span>
              <strong className="text-lg tabular-nums">{formatINR(proposal.totalExistingLoanAmount)}</strong>
            </div>
            <div>
              <span className="text-xs text-ink-muted block">Total Known EMIs</span>
              <strong className="text-lg tabular-nums">{formatINR(proposal.totalExistingEmi)}</strong>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-line bg-surface-secondary text-xs font-semibold text-ink-secondary">
                  <th className="p-3">Nature of Loan</th>
                  <th className="p-3">Loan Amount</th>
                  <th className="p-3">EMI</th>
                  <th className="p-3">Bank</th>
                  <th className="p-3">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-sm">
                {(proposal.existingLoans || []).length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-4 text-center text-ink-muted">No existing loans recorded.</td>
                  </tr>
                ) : (
                  proposal.existingLoans.map((l, i) => (
                    <tr key={i}>
                      <td className="p-3 font-medium">{l.loanNature}</td>
                      <td className="p-3 tabular-nums">{formatINR(l.loanAmount)}</td>
                      <td className="p-3 tabular-nums">
                        {l.emi ? formatINR(l.emi) : 'To be confirmed by lender'}
                      </td>
                      <td className="p-3">{l.bankName || '—'}</td>
                      <td className="p-3 text-ink-secondary">{l.remarks || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {activeTab === 'Linked Properties' && (
        <div className="bg-surface border border-line rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-base font-semibold">
              Linked Properties ({proposal.linkedProperties?.length || 0})
            </h3>
            <PermissionGuard permission={PERMISSIONS.PROPERTIES_LINK}>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => setLinkOpen(true)}>
                  <Plus className="w-4 h-4" />
                  Link Existing Property
                </Button>
                <Link to={`/properties/new?linkToProposalId=${id}`}>
                  <Button size="sm">Register New Property</Button>
                </Link>
              </div>
            </PermissionGuard>
          </div>

          {(proposal.linkedProperties || []).length === 0 ? (
            <p className="text-sm text-ink-muted">No properties linked to this proposal yet.</p>
          ) : (
            <div className="space-y-3">
              {proposal.linkedProperties.map((lp) => (
                <div
                  key={lp.linkId}
                  className="p-4 rounded-xl border border-line bg-surface-secondary flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="space-y-1">
                    <Link
                      to={`/properties/${lp.property.id}`}
                      className="text-sm font-semibold text-accent hover:underline"
                    >
                      {lp.property.propertyNumber} — {lp.property.description}
                    </Link>
                    <p className="text-xs text-ink-secondary">
                      Owners: {(lp.property.owners || []).map((o) => o.partyId?.name).filter(Boolean).join(', ') || '—'} ·
                      Sy. {(lp.property.parcels || []).map((p) => p.surveyNumber).filter(Boolean).join(', ') || '—'}
                    </p>
                    <p className="text-xs text-ink-primary tabular-nums">
                      Owner Rate: {formatINR(lp.property.valuations?.ownerRate?.amount)} · Card Value:{' '}
                      {formatINR(lp.property.valuations?.cardValue?.amount)} · Market Value:{' '}
                      {formatINR(lp.property.valuations?.marketValue?.amount)}
                    </p>
                  </div>
                  <PermissionGuard permission={PERMISSIONS.PROPERTIES_LINK}>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => unlinkMut.mutate(lp.property.id)}
                    >
                      <Trash2 className="w-4 h-4 text-danger" />
                      Unlink
                    </Button>
                  </PermissionGuard>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === 'Promoter / Borrower Details' && (
        <div className="bg-surface border border-line rounded-xl p-6 space-y-5">
          <div>
            <h3 className="text-sm font-semibold text-ink-secondary mb-1">
              Details of the Promoter / Borrower
            </h3>
            <p className="text-sm whitespace-pre-wrap">
              {proposal.promoterBorrowerDetails || 'Not provided'}
            </p>
          </div>
          <hr className="border-line" />
          <div>
            <h3 className="text-sm font-semibold text-ink-secondary mb-1">
              Nature of the Loan (Narrative)
            </h3>
            <p className="text-sm whitespace-pre-wrap">
              {proposal.natureOfLoanNarrative || 'Not provided'}
            </p>
          </div>
        </div>
      )}

      {activeTab === 'Documents' && (
        <div className="space-y-5">
          <PermissionGuard permission={PERMISSIONS.DOCUMENTS_UPLOAD}>
            <FileUploader
              resourceType="PROPOSAL"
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

      {activeTab === 'Reports' && (
        <div className="bg-surface border border-line rounded-xl p-6 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-semibold">Issued Report Snapshots</h3>
            <PermissionGuard permission={PERMISSIONS.REPORTS_GENERATE}>
              <Link to={`/reports/new?resourceType=PROPOSAL&resourceId=${id}`}>
                <Button size="sm">New Report</Button>
              </Link>
            </PermissionGuard>
          </div>
          {reports.length === 0 ? (
            <p className="text-sm text-ink-muted">No reports issued for this proposal yet.</p>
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

      {/* Original Loan Proposal Form View Modal */}
      <Dialog
        open={printOpen}
        onClose={() => setPrintOpen(false)}
        title="Original Loan Proposal Form View (2-Page Structure)"
        description="Matches the RPRG Law Firm Loan Proposal Form Page 1 and Page 2 layout."
        maxWidth="max-w-5xl"
      >
        <div className="space-y-4">
          <div className="p-5 bg-gray-200 text-black text-xs space-y-5 max-h-[68vh] overflow-y-auto rounded-[8px]">
            {/* Page 1 */}
            <div className="bg-white border border-gray-300 shadow-sm p-6 space-y-3">
              <div className="flex justify-between items-start">
                <div className="w-[28%] font-semibold">
                  S.NO. : <span className="font-normal">{proposal.proposalNumber}</span>
                </div>
                <div className="w-[44%] text-center">
                  <div className="text-[14px] font-bold tracking-wide">RPRG LAW FIRM</div>
                  <div className="text-[12px] font-bold mt-0.5">PROPOSAL DETAILS</div>
                </div>
                <div className="w-[28%] text-right font-semibold">
                  DATE :{' '}
                  <span className="inline-block min-w-[110px] border-b border-black font-normal text-left px-1">
                    {formatDate(proposal.proposalDate)}
                  </span>
                </div>
              </div>

              <div className="border border-black">
                {/* Borrower & Reference */}
                <div className="grid grid-cols-2 border-b border-black">
                  <div className="p-2.5 border-r border-black space-y-1">
                    <div className="font-semibold">Borrower Name &amp; Address :</div>
                    <div className="border-b border-black min-h-[18px]">
                      {proposal.borrowerPartyId?.name || ''}
                    </div>
                    <div className="border-b border-black min-h-[18px]">
                      {proposal.borrowerPartyId?.fullAddressText || ''}
                    </div>
                    <div className="flex items-end gap-1.5 pt-0.5">
                      <span className="font-semibold whitespace-nowrap">Mobile No. :</span>
                      <span className="flex-1 border-b border-black min-h-[16px]">
                        {proposal.borrowerPartyId?.mobile || ''}
                      </span>
                    </div>
                    <div className="flex items-end gap-1.5">
                      <span className="font-semibold whitespace-nowrap">Email Id :</span>
                      <span className="flex-1 border-b border-black min-h-[16px]">
                        {proposal.borrowerPartyId?.email || ''}
                      </span>
                    </div>
                  </div>
                  <div className="p-2.5 space-y-1">
                    <div className="font-semibold">Reference Name &amp; Address :</div>
                    <div className="border-b border-black min-h-[18px]">
                      {proposal.referencePartyId?.name || ''}
                    </div>
                    <div className="border-b border-black min-h-[18px]">
                      {proposal.referencePartyId?.fullAddressText || ''}
                    </div>
                    <div className="flex items-end gap-1.5 pt-0.5">
                      <span className="font-semibold whitespace-nowrap">Mobile No. :</span>
                      <span className="flex-1 border-b border-black min-h-[16px]">
                        {proposal.referencePartyId?.mobile || ''}
                      </span>
                    </div>
                    <div className="flex items-end gap-1.5">
                      <span className="font-semibold whitespace-nowrap">Email Id :</span>
                      <span className="flex-1 border-b border-black min-h-[16px]">
                        {proposal.referencePartyId?.email || ''}
                      </span>
                    </div>
                  </div>
                </div>

                {/* KYC & ITR Side-by-Side */}
                <div className="grid grid-cols-2 border-b border-black">
                  <table className="w-full border-collapse border-r border-black">
                    <thead>
                      <tr>
                        <th className="border-b border-r border-black p-1.5 text-center w-[12%]">S.NO.</th>
                        <th className="border-b border-r border-black p-1.5 text-center w-[32%]">KYC</th>
                        <th className="border-b border-r border-black p-1.5 text-center w-[28%]">PAN Card</th>
                        <th className="border-b border-black p-1.5 text-center w-[28%]">Aadhar Card</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Array.from({ length: Math.max(4, (proposal.kycRecords || []).length) }).map((_, i) => {
                        const k = (proposal.kycRecords || [])[i];
                        return (
                          <tr key={i} className="border-b last:border-b-0 border-black">
                            <td className="border-r border-black p-1.5 text-center h-6">{k ? `${i + 1}.` : ''}</td>
                            <td className="border-r border-black p-1.5">{k?.partyLabel || ''}</td>
                            <td className="border-r border-black p-1.5">
                              {k && k.panStatus !== 'NOT_PROVIDED'
                                ? `${k.panStatus}${k.panMasked ? ` (${k.panMasked})` : ''}`
                                : ''}
                            </td>
                            <td className="p-1.5">
                              {k && k.partyRole !== 'FIRM_COMPANY' && k.aadhaarStatus !== 'NOT_PROVIDED'
                                ? `${k.aadhaarStatus}${k.aadhaarMasked ? ` (${k.aadhaarMasked})` : ''}`
                                : ''}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>

                  {(() => {
                    const years = [...new Set((proposal.itrRecords || []).map((r) => r.yearLabel))];
                    const itrYears = years.length > 0 ? years : ['2026-27', '2025-26', '2024-25'];
                    const parties = [];
                    const seen = new Set();
                    for (const r of proposal.itrRecords || []) {
                      const key = `${r.partyRole}::${r.partyLabel}`;
                      if (!seen.has(key)) {
                        seen.add(key);
                        parties.push({ partyRole: r.partyRole, partyLabel: r.partyLabel });
                      }
                    }
                    const rowCount = Math.max(4, parties.length);
                    return (
                      <table className="w-full border-collapse">
                        <thead>
                          <tr>
                            <th className="border-b border-r border-black p-1.5 text-center w-[12%]">S.NO.</th>
                            <th className="border-b border-r border-black p-1.5 text-center w-[28%]">ITR</th>
                            {itrYears.map((yr, yi) => (
                              <th
                                key={yr}
                                className={`border-b border-black p-1.5 text-center ${
                                  yi < itrYears.length - 1 ? 'border-r' : ''
                                }`}
                              >
                                {yr}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {Array.from({ length: rowCount }).map((_, i) => {
                            const p = parties[i];
                            return (
                              <tr key={i} className="border-b last:border-b-0 border-black">
                                <td className="border-r border-black p-1.5 text-center h-6">
                                  {p ? `${i + 1}.` : ''}
                                </td>
                                <td className="border-r border-black p-1.5">{p?.partyLabel || ''}</td>
                                {itrYears.map((yr, yi) => {
                                  const cell = p
                                    ? (proposal.itrRecords || []).find(
                                        (r) =>
                                          r.partyRole === p.partyRole &&
                                          r.partyLabel === p.partyLabel &&
                                          r.yearLabel === yr
                                      )
                                    : null;
                                  return (
                                    <td
                                      key={yr}
                                      className={`p-1.5 ${yi < itrYears.length - 1 ? 'border-r border-black' : ''}`}
                                    >
                                      {cell && cell.status !== 'NOT_PROVIDED' ? cell.status : ''}
                                    </td>
                                  );
                                })}
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    );
                  })()}
                </div>

                {/* Nature of Loan & GST Details */}
                <div className="grid grid-cols-2">
                  <div className="border-r border-black">
                    <div className="p-1.5 border-b border-black font-semibold">
                      Nature of Loan :{' '}
                      <span className="font-normal">
                        {[proposal.loanTypeLabel, proposal.bankName].filter(Boolean).join(' | ')}
                      </span>
                    </div>
                    <div className="h-5 border-b border-black" />
                    <div className="h-5" />
                  </div>
                  <div>
                    <div className="p-1.5 border-b border-black font-semibold">
                      GST Details{' '}
                      {(proposal.gstRecords || []).some(
                        (g) => g.registrationStatus !== 'NOT_PROVIDED' || g.gstin
                      ) && (
                        <span className="font-normal">
                          :{' '}
                          {(proposal.gstRecords || [])
                            .map((g) => `${g.registrationStatus} ${g.gstin || ''}`.trim())
                            .join('; ')}
                        </span>
                      )}
                    </div>
                    <div className="h-5 border-b border-black" />
                    <div className="h-5" />
                  </div>
                </div>
              </div>

              <div className="pt-2">
                <span className="font-semibold">Notes : </span>
                <span className="whitespace-pre-wrap">{proposal.notes || ''}</span>
              </div>
            </div>

            {/* Page 2 */}
            <div className="bg-white border border-gray-300 shadow-sm p-6 space-y-5">
              <div className="border border-black">
                <div className="grid grid-cols-12 border-b border-black">
                  <div className="col-span-6 border-r border-black">
                    <table className="w-full border-collapse">
                      <thead>
                        <tr>
                          <th className="border-b border-r border-black p-1.5 text-left">Nature of loan</th>
                          <th className="border-b border-r border-black p-1.5 text-left">Loan amount</th>
                          <th className="border-b border-r border-black p-1.5 text-left">EMI</th>
                          <th className="border-b border-r border-black p-1.5 text-left">Bank</th>
                          <th className="border-b border-black p-1.5 text-left">Remarks</th>
                        </tr>
                      </thead>
                      <tbody>
                        {Array.from({ length: Math.max(4, (proposal.existingLoans || []).length) }).map(
                          (_, i) => {
                            const l = (proposal.existingLoans || [])[i];
                            return (
                              <tr key={i} className="border-b last:border-b-0 border-black">
                                <td className="border-r border-black p-1.5 h-6">{l?.loanNature || ''}</td>
                                <td className="border-r border-black p-1.5">
                                  {l?.loanAmount ? formatINR(l.loanAmount) : ''}
                                </td>
                                <td className="border-r border-black p-1.5">
                                  {l ? (l.emi ? formatINR(l.emi) : 'TBC') : ''}
                                </td>
                                <td className="border-r border-black p-1.5">{l?.bankName || ''}</td>
                                <td className="p-1.5">{l?.remarks || ''}</td>
                              </tr>
                            );
                          }
                        )}
                      </tbody>
                    </table>
                  </div>
                  <div className="col-span-6 p-2.5 space-y-1.5">
                    <div className="font-semibold">Property Details :</div>
                    {Array.from({
                      length: Math.max(3, (proposal.linkedProperties || []).length),
                    }).map((_, i) => {
                      const lp = (proposal.linkedProperties || [])[i];
                      return (
                        <div key={i} className="border-b border-black min-h-[18px]">
                          {lp
                            ? `${lp.property.propertyNumber}${
                                lp.property.description ? ` — ${lp.property.description}` : ''
                              }`
                            : ''}
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-12">
                  <div className="col-span-6 border-r border-black p-2 min-h-[42px]">
                    <div className="font-semibold">Loan amount required :</div>
                    <div className="mt-1 font-semibold">
                      {proposal.requestedLoanAmount ? formatINR(proposal.requestedLoanAmount) : ''}
                    </div>
                  </div>
                  <div className="col-span-6 p-2 min-h-[42px] grid grid-cols-2 gap-3">
                    <div>
                      <div className="font-semibold">Card Value :</div>
                      <div className="mt-1">
                        {(proposal.linkedProperties || [])
                          .map((lp) =>
                            lp.property.valuations?.cardValue?.amount
                              ? `${lp.property.propertyNumber}: ${formatINR(
                                  lp.property.valuations.cardValue.amount
                                )}`
                              : ''
                          )
                          .filter(Boolean)
                          .join('; ')}
                      </div>
                    </div>
                    <div>
                      <div className="font-semibold">Market Value :</div>
                      <div className="mt-1">
                        {(proposal.linkedProperties || [])
                          .map((lp) =>
                            lp.property.valuations?.marketValue?.amount
                              ? `${lp.property.propertyNumber}: ${formatINR(
                                  lp.property.valuations.marketValue.amount
                                )}`
                              : ''
                          )
                          .filter(Boolean)
                          .join('; ')}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="pt-2 space-y-3">
                <div className="grid grid-cols-2 text-center font-bold uppercase">
                  <div>DETAILS OF THE PROMOTER / BORROWER</div>
                  <div>NATURE OF THE LOAN</div>
                </div>
                {proposal.promoterBorrowerDetails || proposal.natureOfLoanNarrative ? (
                  <div className="grid grid-cols-2 gap-4 border-t border-b border-black py-2 min-h-[96px]">
                    <div className="whitespace-pre-wrap border-r border-gray-300 pr-3">
                      {proposal.promoterBorrowerDetails || ''}
                    </div>
                    <div className="whitespace-pre-wrap">{proposal.natureOfLoanNarrative || ''}</div>
                  </div>
                ) : (
                  <div className="space-y-4 pt-1">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="border-b border-black h-4" />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => window.print()}>
              <Printer className="w-4 h-4" />
              Print
            </Button>
            <Link to={`/reports/new?resourceType=PROPOSAL&resourceId=${id}`}>
              <Button>Export PDF / Word</Button>
            </Link>
          </div>
        </div>
      </Dialog>

      <Dialog open={linkOpen} onClose={() => setLinkOpen(false)} title="Link Master Property">
        <div className="space-y-4">
          <Select
            label="Select Property"
            placeholder="Choose property..."
            value={selectedPropertyId}
            onChange={(e) => setSelectedPropertyId(e.target.value)}
            options={(allPropsResp?.data || []).map((pr) => ({
              value: pr.id,
              label: `${pr.propertyNumber} — ${pr.description || 'Property'}`,
            }))}
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setLinkOpen(false)}>Cancel</Button>
            <Button
              disabled={!selectedPropertyId}
              loading={linkMut.isPending}
              onClick={() => linkMut.mutate(selectedPropertyId)}
            >
              Link Property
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
        title="Archive Loan Proposal"
        message={`Archive ${proposal.proposalNumber}?`}
        confirmLabel="Archive"
        onConfirm={(reason) => archiveMut.mutate(reason)}
      />
    </div>
  );
}

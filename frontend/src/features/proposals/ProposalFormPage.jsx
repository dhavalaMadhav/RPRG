import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Trash2,
  Save,
  ChevronLeft,
  ChevronRight,
  Building2,
  AlertTriangle,
  Search,
} from 'lucide-react';
import { proposalsApi } from '../../services/proposals.api.js';
import { propertiesApi } from '../../services/properties.api.js';
import { mastersApi } from '../../services/masters.api.js';
import { extractApiError } from '../../services/apiClient.js';
import { useToast } from '../../context/ToastContext.jsx';
import {
  APPLICABILITY_OPTIONS,
  DEFAULT_ITR_YEARS,
  INFORMATION_STATUS_OPTIONS,
} from '../../constants/index.js';
import { PageHeader } from '../../components/shared/PageHeader.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input, Select, Textarea } from '../../components/ui/FormControls.jsx';
import { CurrencyInput } from '../../components/ui/CurrencyInput.jsx';
import { Dialog } from '../../components/ui/Dialog.jsx';
import { LoadingSkeleton } from '../../components/ui/FeedbackStates.jsx';
import { PartyFields } from '../../components/forms/PartyFields.jsx';
import { KYCMatrix } from '../../components/forms/KYCMatrix.jsx';
import { ITRMatrix } from '../../components/forms/ITRMatrix.jsx';
import { LoanDetailsTable } from '../../components/forms/LoanDetailsTable.jsx';
import { toDateInputValue, formatINR } from '../../utils/format.js';

const STEPS = [
  '1. Applicant & Reference',
  '2. KYC Documents',
  '3. Income Tax Returns',
  '4. Nature of Loan & GST',
  '5. Loan Details Table',
  '6. Property & Valuation',
  '7. Promoter / Borrower',
  '8. Nature of Loan Narrative',
  '9. Supporting Documents',
  '10. Review & Save',
];

function buildDefaultItrRows() {
  const parties = [
    { partyRole: 'APPLICANT', partyLabel: 'Applicant' },
    { partyRole: 'CO_APPLICANT', partyLabel: 'Co-Applicant' },
    { partyRole: 'FIRM_COMPANY', partyLabel: 'Firm / Company' },
  ];
  const rows = [];
  for (const p of parties) {
    for (const y of DEFAULT_ITR_YEARS) {
      rows.push({
        ...p,
        yearLabel: y,
        yearClassification: 'NOT_CONFIRMED',
        status: 'NOT_PROVIDED',
        applicability: 'APPLICABLE',
        remarks: '',
      });
    }
  }
  return rows;
}

const INITIAL_FORM = {
  proposalDate: toDateInputValue(new Date()),
  borrowerTypeId: '',
  status: 'Information Collection',
  borrower: { name: '', mobile: '', email: '', fullAddressText: '' },
  reference: { name: '', mobile: '', email: '', fullAddressText: '' },
  additionalParties: [],
  kycRecords: [
    {
      partyRole: 'APPLICANT',
      partyLabel: 'Applicant',
      panStatus: 'NOT_PROVIDED',
      panApplicability: 'APPLICABLE',
      aadhaarStatus: 'NOT_PROVIDED',
      aadhaarApplicability: 'NOT_CONFIRMED',
      panRemarks: '',
    },
    {
      partyRole: 'CO_APPLICANT',
      partyLabel: 'Co-Applicant',
      panStatus: 'NOT_PROVIDED',
      panApplicability: 'NOT_CONFIRMED',
      aadhaarStatus: 'NOT_PROVIDED',
      aadhaarApplicability: 'NOT_CONFIRMED',
      panRemarks: '',
    },
    {
      partyRole: 'FIRM_COMPANY',
      partyLabel: 'Firm / Company',
      panStatus: 'NOT_PROVIDED',
      panApplicability: 'NOT_CONFIRMED',
      aadhaarStatus: 'NOT_PROVIDED',
      aadhaarApplicability: 'NOT_APPLICABLE',
      panRemarks: '',
    },
  ],
  itrRecords: buildDefaultItrRows(),
  loanTypeId: '',
  bankId: '',
  requestedLoanAmount: '',
  gstRecords: [
    {
      applicability: 'NOT_CONFIRMED',
      registrationStatus: 'NOT_PROVIDED',
      gstin: '',
      registeredBusinessName: '',
      remarks: '',
    },
  ],
  notes: '',
  existingLoans: [],
  promoterBorrowerDetails: '',
  natureOfLoanNarrative: '',
  documentChecklist: [
    { categoryLabel: 'Applicant Identification', applicableTo: 'Applicant', status: 'NOT_PROVIDED', remarks: '' },
    { categoryLabel: 'PAN Card Copy', applicableTo: 'Applicant / Co-Applicant', status: 'NOT_PROVIDED', remarks: '' },
    { categoryLabel: 'Aadhaar (Masked / Authorized)', applicableTo: 'Applicant / Co-Applicant', status: 'NOT_PROVIDED', remarks: '' },
    { categoryLabel: 'ITR Documents', applicableTo: 'Applicable Parties', status: 'NOT_PROVIDED', remarks: '' },
    { categoryLabel: 'GST Registration & Returns', applicableTo: 'Firm / Company', status: 'NOT_PROVIDED', remarks: '' },
    { categoryLabel: 'Property Title / EC / ROR Documents', applicableTo: 'Linked Properties', status: 'NOT_PROVIDED', remarks: '' },
  ],
  selectedProperties: [],
};

export function ProposalFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();

  const [step, setStep] = useState(0);
  const [form, setForm] = useState(INITIAL_FORM);
  const [version, setVersion] = useState(1);
  const [propSearch, setPropSearch] = useState('');
  const [conflictInfo, setConflictInfo] = useState(null);

  const { data: existing, isLoading: loadingProp } = useQuery({
    queryKey: ['proposal', id],
    queryFn: () => proposalsApi.get(id),
    enabled: isEdit,
  });

  const { data: borrowerTypes = [] } = useQuery({
    queryKey: ['masters', 'BORROWER_TYPE'],
    queryFn: () => mastersApi.listByCategory('BORROWER_TYPE'),
  });
  const { data: loanTypes = [] } = useQuery({
    queryKey: ['masters', 'LOAN_TYPE'],
    queryFn: () => mastersApi.listByCategory('LOAN_TYPE'),
  });
  const { data: banks = [] } = useQuery({
    queryKey: ['masters', 'BANK'],
    queryFn: () => mastersApi.listByCategory('BANK'),
  });
  const { data: statuses = [] } = useQuery({
    queryKey: ['masters', 'PROPOSAL_STATUS'],
    queryFn: () => mastersApi.listByCategory('PROPOSAL_STATUS'),
  });

  const { data: propSearchResults } = useQuery({
    queryKey: ['property-picker', propSearch],
    queryFn: () => propertiesApi.list({ search: propSearch, limit: 10 }),
    enabled: step === 5,
  });

  useEffect(() => {
    if (existing) {
      setVersion(existing.version);
      setForm({
        proposalDate: toDateInputValue(existing.proposalDate),
        borrowerTypeId: existing.borrowerTypeId || '',
        status: existing.status || 'Information Collection',
        borrower: existing.borrowerPartyId
          ? {
              partyId: existing.borrowerPartyId._id,
              updateParty: true,
              name: existing.borrowerPartyId.name || '',
              mobile: existing.borrowerPartyId.mobile || '',
              email: existing.borrowerPartyId.email || '',
              fullAddressText: existing.borrowerPartyId.fullAddressText || '',
            }
          : INITIAL_FORM.borrower,
        reference: existing.referencePartyId
          ? {
              partyId: existing.referencePartyId._id,
              updateParty: true,
              name: existing.referencePartyId.name || '',
              mobile: existing.referencePartyId.mobile || '',
              email: existing.referencePartyId.email || '',
              fullAddressText: existing.referencePartyId.fullAddressText || '',
            }
          : INITIAL_FORM.reference,
        additionalParties: (existing.parties || [])
          .filter((p) => p.role !== 'APPLICANT' && p.partyId)
          .map((p) => ({
            partyId: p.partyId._id,
            updateParty: true,
            role: p.role,
            name: p.partyId.name || '',
            mobile: p.partyId.mobile || '',
            email: p.partyId.email || '',
            fullAddressText: p.partyId.fullAddressText || '',
          })),
        kycRecords: existing.kycRecords?.length > 0 ? existing.kycRecords : INITIAL_FORM.kycRecords,
        itrRecords: existing.itrRecords?.length > 0 ? existing.itrRecords : INITIAL_FORM.itrRecords,
        loanTypeId: existing.loanTypeId || '',
        bankId: existing.bankId || '',
        requestedLoanAmount: existing.requestedLoanAmount || '',
        gstRecords: existing.gstRecords?.length > 0 ? existing.gstRecords : INITIAL_FORM.gstRecords,
        notes: existing.notes || '',
        existingLoans: existing.existingLoans || [],
        promoterBorrowerDetails: existing.promoterBorrowerDetails || '',
        natureOfLoanNarrative: existing.natureOfLoanNarrative || '',
        documentChecklist:
          existing.documentChecklist?.length > 0
            ? existing.documentChecklist
            : INITIAL_FORM.documentChecklist,
        selectedProperties: (existing.linkedProperties || []).map((lp) => lp.property),
      });
    }
  }, [existing]);

  const saveMut = useMutation({
    mutationFn: async ({ recordStatus, redirectAfter = true }) => {
      const payload = {
        proposalDate: form.proposalDate,
        borrowerTypeId: form.borrowerTypeId || null,
        borrower: form.borrower?.name?.trim() ? form.borrower : null,
        reference: form.reference?.name?.trim() ? form.reference : null,
        additionalParties: form.additionalParties.filter((p) => p.name?.trim()),
        kycRecords: form.kycRecords,
        itrRecords: form.itrRecords,
        gstRecords: form.gstRecords,
        loanTypeId: form.loanTypeId || null,
        bankId: form.bankId || null,
        requestedLoanAmount: form.requestedLoanAmount || null,
        existingLoans: form.existingLoans,
        promoterBorrowerDetails: form.promoterBorrowerDetails,
        natureOfLoanNarrative: form.natureOfLoanNarrative,
        notes: form.notes,
        documentChecklist: form.documentChecklist,
        status: recordStatus === 'DRAFT' ? 'Draft' : form.status,
        recordStatus,
        ...(isEdit ? { version } : { propertyIds: form.selectedProperties.map((p) => p.id) }),
      };

      const saved = isEdit
        ? await proposalsApi.update(id, payload)
        : await proposalsApi.create(payload);

      return { saved, redirectAfter };
    },
    onSuccess: ({ saved, redirectAfter }) => {
      queryClient.invalidateQueries({ queryKey: ['proposals'] });
      queryClient.invalidateQueries({ queryKey: ['proposal', id] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      toast.success(
        saved.recordStatus === 'DRAFT'
          ? `Draft ${saved.proposalNumber} saved.`
          : `Proposal ${saved.proposalNumber} saved.`
      );
      if (redirectAfter) {
        navigate(`/proposals/${saved.id}`);
      }
    },
    onError: (err) => {
      if (err?.response?.status === 409 && err?.response?.data?.error?.code === 'VERSION_CONFLICT') {
        setConflictInfo({
          currentVersion: err.response.data.currentVersion,
          message: err.response.data.error.message,
        });
        return;
      }
      toast.error(extractApiError(err, 'Unable to save loan proposal.'));
    },
  });

  const handleLinkProperty = async (prop) => {
    const already = form.selectedProperties.some((p) => p.id === prop.id);
    if (already) return;
    if (isEdit) {
      try {
        await proposalsApi.linkProperty(id, { propertyId: prop.id });
        toast.success(`Linked ${prop.propertyNumber}.`);
        queryClient.invalidateQueries({ queryKey: ['proposal', id] });
      } catch (err) {
        toast.error(extractApiError(err));
        return;
      }
    }
    setForm((f) => ({ ...f, selectedProperties: [...f.selectedProperties, prop] }));
  };

  const handleUnlinkProperty = async (propId) => {
    if (isEdit) {
      try {
        await proposalsApi.unlinkProperty(id, propId);
        toast.success('Property unlinked (master property record preserved).');
        queryClient.invalidateQueries({ queryKey: ['proposal', id] });
      } catch (err) {
        toast.error(extractApiError(err));
        return;
      }
    }
    setForm((f) => ({
      ...f,
      selectedProperties: f.selectedProperties.filter((p) => p.id !== propId),
    }));
  };

  const addCoApplicant = () => {
    const coCount = form.additionalParties.filter((p) => p.role === 'CO_APPLICANT').length + 2;
    setForm((f) => ({
      ...f,
      additionalParties: [
        ...f.additionalParties,
        { role: 'CO_APPLICANT', name: '', mobile: '', email: '', fullAddressText: '' },
      ],
      kycRecords: [
        ...f.kycRecords,
        {
          partyRole: 'CO_APPLICANT',
          partyLabel: `Co-Applicant #${coCount}`,
          panStatus: 'NOT_PROVIDED',
          panApplicability: 'APPLICABLE',
          aadhaarStatus: 'NOT_PROVIDED',
          aadhaarApplicability: 'NOT_CONFIRMED',
          panRemarks: '',
        },
      ],
    }));
  };

  if (isEdit && loadingProp) return <LoadingSkeleton rows={10} />;

  return (
    <div className="space-y-6">
      <PageHeader
        title={isEdit ? `Edit Loan Proposal ${existing?.proposalNumber || ''}` : 'Create Loan Proposal'}
        subtitle="Preserves Page 1 and Page 2 structure of the RPRG Loan Proposal Form. Backend-persisted drafts."
        breadcrumbs={[
          { label: 'Loan Proposals', to: '/proposals' },
          { label: isEdit ? existing?.proposalNumber || 'Edit' : 'Create Proposal' },
        ]}
        actions={
          <>
            <Button variant="secondary" onClick={() => navigate(-1)}>
              Cancel
            </Button>
            <Button
              variant="secondary"
              loading={saveMut.isPending}
              onClick={() => saveMut.mutate({ recordStatus: 'DRAFT' })}
            >
              Save as Draft
            </Button>
            <Button
              loading={saveMut.isPending}
              onClick={() => saveMut.mutate({ recordStatus: 'ACTIVE' })}
            >
              <Save className="w-4 h-4" />
              Save Proposal
            </Button>
          </>
        }
      />

      {/* Stepper Bar */}
      <div className="bg-surface border border-line rounded-xl p-2 overflow-x-auto">
        <div className="flex gap-1 min-w-max">
          {STEPS.map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => setStep(idx)}
              className={`px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                step === idx
                  ? 'bg-accent text-white'
                  : 'text-ink-secondary hover:bg-surface-secondary hover:text-ink-primary'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Step Content */}
      <div className="bg-surface border border-line rounded-xl p-6 space-y-6">
        {step === 0 && (
          <div className="space-y-6">
            <h2 className="section-title text-ink-primary">Step 1 — Applicant and Reference Details (Page 1)</h2>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <Input
                label="S. No. (Proposal Number)"
                disabled
                value={isEdit ? existing?.proposalNumber : 'Auto-generated (RPRG/LP/YYYY/NNNN)'}
              />
              <Input
                label="Date"
                type="date"
                value={form.proposalDate}
                onChange={(e) => setForm((f) => ({ ...f, proposalDate: e.target.value }))}
              />
              <Select
                label="Borrower Type"
                placeholder="Select Borrower Type"
                value={form.borrowerTypeId}
                onChange={(e) => setForm((f) => ({ ...f, borrowerTypeId: e.target.value }))}
                options={borrowerTypes.map((b) => ({ value: b._id, label: b.label }))}
              />
              <Select
                label="Internal Record Status"
                value={form.status}
                onChange={(e) => setForm((f) => ({ ...f, status: e.target.value }))}
                options={statuses.map((s) => ({ value: s.label, label: s.label }))}
              />
            </div>

            <div className="p-4 rounded-xl border border-line bg-surface-secondary">
              <PartyFields
                title="Borrower Name & Address / Mobile No. / Email ID"
                requiredName
                value={form.borrower}
                onChange={(borrower) => setForm((f) => ({ ...f, borrower }))}
              />
            </div>

            <div className="p-4 rounded-xl border border-line bg-surface-secondary">
              <PartyFields
                title="Reference Name & Address (Person who referred/introduced the borrower)"
                value={form.reference}
                onChange={(reference) => setForm((f) => ({ ...f, reference }))}
              />
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">Co-Applicants / Firm / Company</h3>
                <Button variant="secondary" size="sm" onClick={addCoApplicant}>
                  <Plus className="w-4 h-4" />
                  Add Co-Applicant / Party
                </Button>
              </div>
              {form.additionalParties.map((ap, idx) => (
                <div key={idx} className="p-4 rounded-xl border border-line bg-surface-secondary space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="w-56">
                      <Select
                        label="Party Role"
                        value={ap.role || 'CO_APPLICANT'}
                        onChange={(e) => {
                          const next = [...form.additionalParties];
                          next[idx] = { ...ap, role: e.target.value };
                          setForm((f) => ({ ...f, additionalParties: next }));
                        }}
                        options={[
                          { value: 'CO_APPLICANT', label: 'Co-Applicant' },
                          { value: 'FIRM_COMPANY', label: 'Firm / Company' },
                          { value: 'PROMOTER', label: 'Promoter' },
                        ]}
                      />
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() =>
                        setForm((f) => ({
                          ...f,
                          additionalParties: f.additionalParties.filter((_, i) => i !== idx),
                        }))
                      }
                    >
                      <Trash2 className="w-4 h-4 text-danger" />
                    </Button>
                  </div>
                  <PartyFields
                    value={ap}
                    onChange={(updated) => {
                      const next = [...form.additionalParties];
                      next[idx] = { ...updated, role: ap.role };
                      setForm((f) => ({ ...f, additionalParties: next }));
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <h2 className="section-title text-ink-primary">Step 2 — KYC Documents (Page 1)</h2>
            <KYCMatrix
              records={form.kycRecords}
              onChange={(kycRecords) => setForm((f) => ({ ...f, kycRecords }))}
            />
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="section-title text-ink-primary">Step 3 — Income Tax Returns (ITR) (Page 1)</h2>
            <ITRMatrix
              records={form.itrRecords}
              onChange={(itrRecords) => setForm((f) => ({ ...f, itrRecords }))}
            />
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <h2 className="section-title text-ink-primary">Step 4 — Nature of Loan, GST Details &amp; Notes (Page 1)</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Select
                label="Nature of Loan (Configurable Category)"
                placeholder="Select Nature of Loan"
                value={form.loanTypeId}
                onChange={(e) => setForm((f) => ({ ...f, loanTypeId: e.target.value }))}
                options={loanTypes.map((l) => ({ value: l._id, label: l.label }))}
              />
              <Select
                label="Approached Bank / Institution (If Known)"
                placeholder="Select Bank"
                value={form.bankId}
                onChange={(e) => setForm((f) => ({ ...f, bankId: e.target.value }))}
                options={banks.map((b) => ({ value: b._id, label: b.label }))}
              />
            </div>

            <div className="p-4 rounded-xl border border-line bg-surface-secondary space-y-3">
              <h3 className="text-sm font-semibold">GST Details</h3>
              {form.gstRecords.map((g, idx) => (
                <div key={idx} className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <Select
                    label="GST Applicability"
                    value={g.applicability}
                    onChange={(e) => {
                      const next = [...form.gstRecords];
                      next[idx] = { ...g, applicability: e.target.value };
                      setForm((f) => ({ ...f, gstRecords: next }));
                    }}
                    options={APPLICABILITY_OPTIONS}
                  />
                  <Select
                    label="GST Registration Status"
                    value={g.registrationStatus}
                    onChange={(e) => {
                      const next = [...form.gstRecords];
                      next[idx] = { ...g, registrationStatus: e.target.value };
                      setForm((f) => ({ ...f, gstRecords: next }));
                    }}
                    options={INFORMATION_STATUS_OPTIONS}
                  />
                  <Input
                    label="GSTIN"
                    value={g.gstin || ''}
                    onChange={(e) => {
                      const next = [...form.gstRecords];
                      next[idx] = { ...g, gstin: e.target.value.toUpperCase() };
                      setForm((f) => ({ ...f, gstRecords: next }));
                    }}
                    placeholder="e.g. 36ABCDE1234F1Z5"
                  />
                  <Input
                    label="Registered Business Name"
                    value={g.registeredBusinessName || ''}
                    onChange={(e) => {
                      const next = [...form.gstRecords];
                      next[idx] = { ...g, registeredBusinessName: e.target.value };
                      setForm((f) => ({ ...f, gstRecords: next }));
                    }}
                  />
                  <div className="md:col-span-2">
                    <Input
                      label="GST Remarks"
                      value={g.remarks || ''}
                      onChange={(e) => {
                        const next = [...form.gstRecords];
                        next[idx] = { ...g, remarks: e.target.value };
                        setForm((f) => ({ ...f, gstRecords: next }));
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <Textarea
              label="Notes (Page 1 Additional Information / Clarification)"
              rows={4}
              value={form.notes}
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
            />
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <h2 className="section-title text-ink-primary">Step 5 — Loan Details Table (Page 2)</h2>
            <p className="text-xs text-ink-secondary">
              Record existing loan obligations or facility details. Leave EMI blank if unknown (&ldquo;To be confirmed by lender&rdquo;).
            </p>
            <LoanDetailsTable
              loans={form.existingLoans}
              banks={banks}
              onChange={(existingLoans) => setForm((f) => ({ ...f, existingLoans }))}
            />
          </div>
        )}

        {step === 5 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="section-title text-ink-primary">
                  Step 6 — Property Details, Valuation &amp; Loan Amount Required (Page 2)
                </h2>
                <p className="text-xs text-ink-secondary">
                  Link one or more master Property Detail records. Updating a property updates all linked proposals.
                </p>
              </div>
              {isEdit && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate(`/properties/new?linkToProposalId=${id}`)}
                >
                  <Building2 className="w-4 h-4" />
                  Register New Property
                </Button>
              )}
            </div>

            <div className="max-w-md">
              <CurrencyInput
                label="Loan Amount Required"
                value={form.requestedLoanAmount}
                onChange={(requestedLoanAmount) =>
                  setForm((f) => ({ ...f, requestedLoanAmount }))
                }
                hint="Explicit requested loan amount (never auto-calculated from property value)."
              />
            </div>

            {/* Currently Selected / Linked Properties */}
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">
                Linked Properties ({form.selectedProperties.length})
              </h3>
              {form.selectedProperties.length === 0 ? (
                <p className="text-xs text-ink-muted">No properties linked yet. Search below to link existing properties.</p>
              ) : (
                <div className="space-y-2">
                  {form.selectedProperties.map((p) => (
                    <div
                      key={p.id}
                      className="p-3.5 rounded-xl border border-line bg-surface-secondary flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="text-xs space-y-0.5">
                        <p className="text-sm font-semibold text-accent">{p.propertyNumber}</p>
                        <p className="text-ink-primary">{p.description || 'Property Record'}</p>
                        <p className="text-ink-secondary">
                          Card Value: {formatINR(p.valuations?.cardValue?.amount)} | Market Value:{' '}
                          {formatINR(p.valuations?.marketValue?.amount)}
                        </p>
                      </div>
                      <Button variant="ghost" size="sm" onClick={() => handleUnlinkProperty(p.id)}>
                        <Trash2 className="w-4 h-4 text-danger" />
                        Unlink
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Search Existing Master Properties */}
            <div className="p-4 rounded-xl border border-line space-y-3">
              <div className="flex items-center gap-2">
                <Search className="w-4 h-4 text-ink-muted" />
                <Input
                  value={propSearch}
                  onChange={(e) => setPropSearch(e.target.value)}
                  placeholder="Search existing properties by Property ID, owner, mobile, survey no., village..."
                />
              </div>
              <div className="max-h-60 overflow-y-auto divide-y divide-line">
                {(propSearchResults?.data || []).map((pr) => {
                  const isLinked = form.selectedProperties.some((s) => s.id === pr.id);
                  return (
                    <div key={pr.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div>
                        <p className="font-semibold text-ink-primary">
                          {pr.propertyNumber} — {pr.description}
                        </p>
                        <p className="text-ink-secondary">
                          Owners: {(pr.owners || []).map((o) => o.partyId?.name).filter(Boolean).join(', ') || '—'} ·
                          Sy. {(pr.parcels || []).map((x) => x.surveyNumber).filter(Boolean).join(', ')} ·
                          Market: {formatINR(pr.valuations?.marketValue?.amount)}
                        </p>
                      </div>
                      <Button
                        size="sm"
                        variant={isLinked ? 'ghost' : 'secondary'}
                        disabled={isLinked}
                        onClick={() => handleLinkProperty(pr)}
                      >
                        {isLinked ? 'Linked' : 'Link Property'}
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {step === 6 && (
          <div className="space-y-4">
            <h2 className="section-title text-ink-primary">
              Step 7 — Details of the Promoter / Borrower (Page 2)
            </h2>
            <Textarea
              label="Details of the Promoter / Borrower"
              rows={8}
              value={form.promoterBorrowerDetails}
              onChange={(e) => setForm((f) => ({ ...f, promoterBorrowerDetails: e.target.value }))}
              placeholder="Factual background of promoter/borrower, experience, business activity, and financial/project details..."
            />
          </div>
        )}

        {step === 7 && (
          <div className="space-y-4">
            <h2 className="section-title text-ink-primary">Step 8 — Nature of the Loan Narrative (Page 2)</h2>
            <Textarea
              label="Nature of the Loan"
              rows={8}
              value={form.natureOfLoanNarrative}
              onChange={(e) => setForm((f) => ({ ...f, natureOfLoanNarrative: e.target.value }))}
              placeholder="Purpose of funds, amount required, intended use of funds, and expected repayment source..."
            />
          </div>
        )}

        {step === 8 && (
          <div className="space-y-4">
            <h2 className="section-title text-ink-primary">Step 9 — Supporting Documents Checklist</h2>
            <div className="space-y-2">
              {form.documentChecklist.map((c, idx) => (
                <div
                  key={idx}
                  className="p-3 rounded-xl border border-line bg-surface-secondary grid grid-cols-1 md:grid-cols-4 gap-3 items-end"
                >
                  <Input
                    label="Document Category"
                    value={c.categoryLabel}
                    onChange={(e) => {
                      const next = [...form.documentChecklist];
                      next[idx] = { ...c, categoryLabel: e.target.value };
                      setForm((f) => ({ ...f, documentChecklist: next }));
                    }}
                  />
                  <Input
                    label="Applicable Party / Property"
                    value={c.applicableTo || ''}
                    onChange={(e) => {
                      const next = [...form.documentChecklist];
                      next[idx] = { ...c, applicableTo: e.target.value };
                      setForm((f) => ({ ...f, documentChecklist: next }));
                    }}
                  />
                  <Select
                    label="Status"
                    value={c.status}
                    onChange={(e) => {
                      const next = [...form.documentChecklist];
                      next[idx] = { ...c, status: e.target.value };
                      setForm((f) => ({ ...f, documentChecklist: next }));
                    }}
                    options={INFORMATION_STATUS_OPTIONS}
                  />
                  <Input
                    label="Remarks"
                    value={c.remarks || ''}
                    onChange={(e) => {
                      const next = [...form.documentChecklist];
                      next[idx] = { ...c, remarks: e.target.value };
                      setForm((f) => ({ ...f, documentChecklist: next }));
                    }}
                  />
                </div>
              ))}
            </div>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                setForm((f) => ({
                  ...f,
                  documentChecklist: [
                    ...f.documentChecklist,
                    { categoryLabel: 'Other Supporting Information', applicableTo: '', status: 'NOT_PROVIDED', remarks: '' },
                  ],
                }))
              }
            >
              <Plus className="w-4 h-4" />
              Add Checklist Row
            </Button>
          </div>
        )}

        {step === 9 && (
          <div className="space-y-4">
            <h2 className="section-title text-ink-primary">Step 10 — Review &amp; Save</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-surface-secondary border border-line text-sm">
              <div>
                <span className="text-xs text-ink-muted block">Borrower</span>
                <strong>{form.borrower.name || 'Not provided'}</strong> ({form.borrower.mobile || 'No mobile'})
                <button type="button" onClick={() => setStep(0)} className="ml-2 text-xs text-accent hover:underline">Edit</button>
              </div>
              <div>
                <span className="text-xs text-ink-muted block">Requested Loan Amount</span>
                <strong className="tabular-nums">{formatINR(form.requestedLoanAmount)}</strong>
                <button type="button" onClick={() => setStep(5)} className="ml-2 text-xs text-accent hover:underline">Edit</button>
              </div>
              <div>
                <span className="text-xs text-ink-muted block">Linked Properties</span>
                <strong>{form.selectedProperties.length} property(ies)</strong>
                <button type="button" onClick={() => setStep(5)} className="ml-2 text-xs text-accent hover:underline">Edit</button>
              </div>
              <div>
                <span className="text-xs text-ink-muted block">Existing Loans Recorded</span>
                <strong>{form.existingLoans.length} row(s)</strong>
                <button type="button" onClick={() => setStep(4)} className="ml-2 text-xs text-accent hover:underline">Edit</button>
              </div>
            </div>

            {!form.borrower.name?.trim() && (
              <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-warning/30 text-xs text-warning">
                Borrower name is missing. You can save as Draft now, or fill in Step 1 before saving as an Active Proposal.
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <Button
                variant="secondary"
                loading={saveMut.isPending}
                onClick={() => saveMut.mutate({ recordStatus: 'DRAFT' })}
              >
                Save as Draft
              </Button>
              <Button
                loading={saveMut.isPending}
                onClick={() => saveMut.mutate({ recordStatus: 'ACTIVE' })}
              >
                <Save className="w-4 h-4" />
                Save Proposal
              </Button>
            </div>
          </div>
        )}

        {/* Step Navigation Footer */}
        <div className="flex items-center justify-between pt-4 border-t border-line">
          <Button
            variant="secondary"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
          >
            <ChevronLeft className="w-4 h-4" />
            Previous Step
          </Button>
          <span className="text-xs text-ink-muted tabular-nums">
            Step {step + 1} of {STEPS.length}
          </span>
          <Button
            variant="secondary"
            disabled={step === STEPS.length - 1}
            onClick={() => setStep((s) => Math.min(STEPS.length - 1, s + 1))}
          >
            Next Step
            <ChevronRight className="w-4 h-4" />
          </Button>
        </div>
      </div>

      {/* HTTP 409 Conflict Dialog */}
      <Dialog
        open={Boolean(conflictInfo)}
        onClose={() => setConflictInfo(null)}
        title="Concurrent Edit Conflict (HTTP 409)"
        description={conflictInfo?.message}
      >
        <div className="space-y-4">
          <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-warning/40 text-xs text-warning flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <p>
              Server version is <strong>v{conflictInfo?.currentVersion}</strong> while your editor held{' '}
              <strong>v{version}</strong>. Reload the latest version to avoid overwriting recent changes.
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConflictInfo(null)}>
              Keep Unsaved Input in Memory
            </Button>
            <Button
              onClick={async () => {
                setConflictInfo(null);
                await queryClient.invalidateQueries({ queryKey: ['proposal', id] });
              }}
            >
              Reload Current Record
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

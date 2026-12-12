import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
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
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import {
  DEFAULT_ITR_YEARS,
  INFORMATION_STATUS_OPTIONS,
} from '../../constants/index.js';
import { PageHeader } from '../../components/shared/PageHeader.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input, Select, Textarea } from '../../components/ui/FormControls.jsx';
import { CurrencyInput } from '../../components/ui/CurrencyInput.jsx';
import { ConfirmationDialog, Dialog } from '../../components/ui/Dialog.jsx';
import { ValidationFeedback } from '../../components/ui/ValidationFeedback.jsx';
import { LoadingSkeleton } from '../../components/ui/FeedbackStates.jsx';
import { FormStepper } from '../../components/shared/FormStepper.jsx';
import { DraftStatusIndicator } from '../../components/shared/DraftStatusIndicator.jsx';
import { PartyFields } from '../../components/forms/PartyFields.jsx';
import { KYCMatrix } from '../../components/forms/KYCMatrix.jsx';
import { ITRMatrix } from '../../components/forms/ITRMatrix.jsx';
import { LoanDetailsTable } from '../../components/forms/LoanDetailsTable.jsx';
import { useFormDraftProgress } from '../../hooks/useFormDraftProgress.js';
import { toDateInputValue, formatINR } from '../../utils/format.js';
import {
  normalizeGstin,
  normalizePan,
  validateAadhaarLast4,
  validateGstin,
  validateIndianMobile,
  validatePan,
} from '../../utils/indianValidators.js';

const STEP_DEFINITIONS = [
  {
    key: 'borrower-reference',
    label: 'Borrower & Reference',
    shortLabel: 'Borrower',
    title: 'Borrower & Reference Details',
  },
  {
    key: 'kyc',
    label: 'KYC Documents',
    shortLabel: 'KYC',
    title: 'KYC Documents',
  },
  {
    key: 'itr',
    label: 'Income Tax Returns',
    shortLabel: 'ITR',
    title: 'Income Tax Returns',
  },
  {
    key: 'loan-gst-notes',
    label: 'Nature of Loan, GST & Notes',
    shortLabel: 'Loan & GST',
    title: 'Nature of Loan, GST & Notes',
  },
  {
    key: 'loan-details',
    label: 'Loan Details Table',
    shortLabel: 'Loans',
    title: 'Loan Details Table',
  },
  {
    key: 'property-loan',
    label: 'Property & Loan Required',
    shortLabel: 'Property',
    title: 'Property & Loan Required',
  },
  {
    key: 'promoter',
    label: 'Promoter / Borrower',
    shortLabel: 'Promoter',
    title: 'Promoter / Borrower',
  },
  {
    key: 'loan-narrative',
    label: 'Nature of Loan Narrative',
    shortLabel: 'Narrative',
    title: 'Nature of Loan Narrative',
  },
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
  borrower: { name: '', mobile: '', email: '', fullAddressText: '' },
  reference: { name: '', mobile: '', email: '', fullAddressText: '' },
  kycRecords: [
    {
      partyRole: 'APPLICANT',
      partyLabel: 'Applicant',
      panStatus: 'NOT_PROVIDED',
      panApplicability: 'APPLICABLE',
      aadhaarStatus: 'NOT_PROVIDED',
      aadhaarApplicability: 'NOT_CONFIRMED',
    },
    {
      partyRole: 'CO_APPLICANT',
      partyLabel: 'Co-Applicant',
      panStatus: 'NOT_PROVIDED',
      panApplicability: 'NOT_CONFIRMED',
      aadhaarStatus: 'NOT_PROVIDED',
      aadhaarApplicability: 'NOT_CONFIRMED',
    },
    {
      partyRole: 'FIRM_COMPANY',
      partyLabel: 'Firm / Company',
      panStatus: 'NOT_PROVIDED',
      panApplicability: 'NOT_CONFIRMED',
      aadhaarStatus: 'NOT_PROVIDED',
      aadhaarApplicability: 'NOT_APPLICABLE',
    },
  ],
  itrRecords: buildDefaultItrRows(),
  loanTypeId: '',
  requestedLoanAmount: '',
  gstRecords: [
    {
      registrationStatus: 'NOT_PROVIDED',
      gstin: '',
    },
  ],
  notes: '',
  existingLoans: [],
  promoterBorrowerDetails: '',
  natureOfLoanNarrative: '',
  selectedProperties: [],
};

function computeProposalStepCompletion(f) {
  return [
    Boolean(f.borrower?.name?.trim()),
    (f.kycRecords || []).some(
      (k) =>
        k.panStatus !== 'NOT_PROVIDED' ||
        (k.partyRole !== 'FIRM_COMPANY' && k.aadhaarStatus !== 'NOT_PROVIDED') ||
        Boolean(k.panNumber?.trim()) ||
        Boolean(k.panMasked?.trim()) ||
        Boolean(k.hasStoredPan) ||
        Boolean(k.aadhaarNumber?.trim()) ||
        Boolean(k.aadhaarMasked?.trim())
    ),
    (f.itrRecords || []).some((r) => r.status !== 'NOT_PROVIDED'),
    Boolean(f.loanTypeId) ||
      (f.gstRecords || []).some(
        (g) => g.registrationStatus !== 'NOT_PROVIDED' || Boolean(g.gstin?.trim())
      ) ||
      Boolean(f.notes?.trim()),
    Array.isArray(f.existingLoans) &&
      f.existingLoans.some(
        (l) =>
          Boolean(l.loanNature?.trim()) ||
          Boolean(l.loanAmount) ||
          Boolean(l.bankId) ||
          Boolean(l.bankName?.trim())
      ),
    Boolean(f.requestedLoanAmount) || (f.selectedProperties?.length || 0) > 0,
    Boolean(f.promoterBorrowerDetails?.trim()),
    Boolean(f.natureOfLoanNarrative?.trim()),
  ];
}

function buildProposalPayload(formState, recordStatus, existingStatus = '') {
  const borrowerMobile = validateIndianMobile(formState.borrower?.mobile || '');
  const refMobile = validateIndianMobile(formState.reference?.mobile || '');

  return {
    proposalDate: formState.proposalDate,
    borrower: formState.borrower?.name?.trim()
      ? {
          ...(formState.borrower.partyId
            ? { partyId: formState.borrower.partyId, updateParty: formState.borrower.updateParty }
            : {}),
          name: formState.borrower.name,
          mobile:
            borrowerMobile.valid && borrowerMobile.normalized
              ? borrowerMobile.normalized
              : formState.borrower.mobile,
          email: formState.borrower.email,
          fullAddressText: formState.borrower.fullAddressText,
        }
      : null,
    reference: formState.reference?.name?.trim()
      ? {
          ...(formState.reference.partyId
            ? { partyId: formState.reference.partyId, updateParty: formState.reference.updateParty }
            : {}),
          name: formState.reference.name,
          mobile:
            refMobile.valid && refMobile.normalized
              ? refMobile.normalized
              : formState.reference.mobile,
          email: formState.reference.email,
          fullAddressText: formState.reference.fullAddressText,
        }
      : null,
    kycRecords: (formState.kycRecords || []).map((k) => ({
      ...k,
      ...(k.panNumber ? { panNumber: normalizePan(k.panNumber) } : {}),
    })),
    itrRecords: formState.itrRecords,
    gstRecords: (formState.gstRecords || []).map((g) => ({
      ...(g._id ? { _id: g._id } : {}),
      registrationStatus: g.registrationStatus,
      gstin: normalizeGstin(g.gstin || ''),
    })),
    loanTypeId: formState.loanTypeId || null,
    requestedLoanAmount: formState.requestedLoanAmount || null,
    existingLoans: (formState.existingLoans || []).map((l) => ({
      ...(l._id ? { _id: l._id } : {}),
      loanNature: l.loanNature || '',
      loanAmount: l.loanAmount || null,
      emi: l.emi || null,
      emiStatus: l.emi ? 'KNOWN' : 'TO_BE_CONFIRMED_BY_LENDER',
      bankId: l.bankId || null,
      bankName: l.bankName || '',
      remarks: l.remarks || '',
    })),
    promoterBorrowerDetails: formState.promoterBorrowerDetails,
    natureOfLoanNarrative: formState.natureOfLoanNarrative,
    notes: formState.notes,
    status: recordStatus === 'DRAFT' ? 'Draft' : existingStatus || 'Information Collection',
    recordStatus,
  };
}

export function ProposalFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { user } = useAuth();

  const [form, setForm] = useState(INITIAL_FORM);
  const [version, setVersion] = useState(1);
  const [propSearch, setPropSearch] = useState('');
  const [conflictInfo, setConflictInfo] = useState(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [loadedRecordStatus, setLoadedRecordStatus] = useState(null);

  const formRef = useRef(form);
  formRef.current = form;
  const hydratedRecordIdRef = useRef(null);

  const handleDraftSaved = useCallback((saved) => {
    setVersion(saved.version);
    setLoadedRecordStatus(saved.recordStatus);
    setForm((prev) => ({
      ...prev,
      borrower:
        prev.borrower?.name?.trim() && saved.borrowerPartyId
          ? {
              ...prev.borrower,
              partyId: saved.borrowerPartyId?._id || saved.borrowerPartyId,
              updateParty: true,
            }
          : prev.borrower,
      reference:
        prev.reference?.name?.trim() && saved.referencePartyId
          ? {
              ...prev.reference,
              partyId: saved.referencePartyId?._id || saved.referencePartyId,
              updateParty: true,
            }
          : prev.reference,
      kycRecords: (prev.kycRecords || []).map((row, idx) => {
        const srv = saved.kycRecords?.[idx];
        if (!srv) return row;
        return {
          ...row,
          _id: srv._id || row._id,
          panMasked: srv.panMasked ?? row.panMasked,
          hasStoredPan: srv.hasStoredPan ?? row.hasStoredPan,
          aadhaarMasked: srv.aadhaarMasked ?? row.aadhaarMasked,
        };
      }),
      itrRecords: (prev.itrRecords || []).map((row, idx) => {
        const srv = saved.itrRecords?.[idx];
        return srv?._id ? { ...row, _id: srv._id } : row;
      }),
      gstRecords: (prev.gstRecords || []).map((row, idx) => {
        const srv = saved.gstRecords?.[idx];
        return srv?._id ? { ...row, _id: srv._id } : row;
      }),
    }));
  }, []);

  const draft = useFormDraftProgress({
    userId: user?.id,
    formType: 'proposal',
    routeRecordId: id || null,
    recordScope: id || 'new',
    totalSteps: STEP_DEFINITIONS.length,
    loadedRecordStatus,
    serializeDraft: () => buildProposalPayload(formRef.current, 'DRAFT'),
    saveDraftApi: async (draftId, payload, expectedVersion) => {
      if (draftId) {
        return proposalsApi.update(draftId, { ...payload, version: expectedVersion });
      }
      return proposalsApi.create({
        ...payload,
        propertyIds: (formRef.current.selectedProperties || []).map((p) => p.id),
      });
    },
    discardDraftApi: (draftId) => proposalsApi.discardDraft(draftId),
    onDraftSaved: handleDraftSaved,
  });

  const step = draft.step;
  const effectiveTargetId = id || draft.activeDraftId;
  const fetchTargetId = id || draft.restoredDraftId;

  const {
    data: existing,
    isLoading: loadingProp,
    isError: fetchError,
  } = useQuery({
    queryKey: ['proposal', fetchTargetId],
    queryFn: () => proposalsApi.get(fetchTargetId),
    enabled: Boolean(fetchTargetId),
    retry: false,
  });

  const { data: loanTypes = [] } = useQuery({
    queryKey: ['masters', 'LOAN_TYPE'],
    queryFn: () => mastersApi.listByCategory('LOAN_TYPE'),
  });
  const { data: banks = [] } = useQuery({
    queryKey: ['masters', 'BANK'],
    queryFn: () => mastersApi.listByCategory('BANK'),
  });

  const { data: propSearchResults } = useQuery({
    queryKey: ['property-picker', propSearch],
    queryFn: () => propertiesApi.list({ search: propSearch, limit: 10 }),
    enabled: step === 5,
  });

  // Invalidate stale restored draft references (missing/archived/already finalized)
  useEffect(() => {
    if (!isEdit && draft.restoredDraftId && (fetchError || (existing && existing.recordStatus !== 'DRAFT'))) {
      hydratedRecordIdRef.current = null;
      draft.invalidateStaleRestoredDraft();
      setForm(INITIAL_FORM);
    }
  }, [draft, existing, fetchError, isEdit]);

  // Hydrate form from backend record (for Edit mode OR restored draft on refresh)
  useEffect(() => {
    if (!existing) return;
    if (!isEdit && existing.recordStatus !== 'DRAFT') return;
    if (hydratedRecordIdRef.current === existing.id) return;

    hydratedRecordIdRef.current = existing.id;
    setVersion(existing.version);
    setLoadedRecordStatus(existing.recordStatus);
    draft.syncServerVersion(existing.version, existing.id);

    setForm({
      proposalDate: toDateInputValue(existing.proposalDate),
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
      kycRecords: existing.kycRecords?.length > 0 ? existing.kycRecords : INITIAL_FORM.kycRecords,
      itrRecords: existing.itrRecords?.length > 0 ? existing.itrRecords : INITIAL_FORM.itrRecords,
      loanTypeId: existing.loanTypeId || '',
      requestedLoanAmount: existing.requestedLoanAmount || '',
      gstRecords:
        existing.gstRecords?.length > 0
          ? existing.gstRecords.map((g) => ({
              _id: g._id,
              registrationStatus: g.registrationStatus || 'NOT_PROVIDED',
              gstin: g.gstin || '',
            }))
          : INITIAL_FORM.gstRecords,
      notes: existing.notes || '',
      existingLoans: existing.existingLoans || [],
      promoterBorrowerDetails: existing.promoterBorrowerDetails || '',
      natureOfLoanNarrative: existing.natureOfLoanNarrative || '',
      selectedProperties: (existing.linkedProperties || []).map((lp) => lp.property),
    });
  }, [draft, existing, isEdit]);

  const isHydratingRecord = Boolean(fetchTargetId) && (loadingProp || (Boolean(existing) && hydratedRecordIdRef.current !== existing?.id));
  const liveStepCompletion = computeProposalStepCompletion(form);

  useEffect(() => {
    if (isHydratingRecord) return;
    draft.syncCompletedSteps(liveStepCompletion);
  }, [draft, isHydratingRecord, liveStepCompletion]);

  const updateForm = useCallback(
    (updater) => {
      setForm((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
        draft.markDirty(computeProposalStepCompletion(next));
        return next;
      });
    },
    [draft]
  );

  const saveMut = useMutation({
    mutationFn: async ({ recordStatus, redirectAfter = true }) => {
      const borrowerMobile = validateIndianMobile(form.borrower?.mobile || '');
      const refMobile = validateIndianMobile(form.reference?.mobile || '');

      if (recordStatus !== 'DRAFT') {
        if (form.borrower?.mobile && !borrowerMobile.valid) {
          draft.goToStep(0);
          throw new Error(`Borrower mobile: ${borrowerMobile.message}`);
        }
        if (form.reference?.mobile && !refMobile.valid) {
          draft.goToStep(0);
          throw new Error(`Reference mobile: ${refMobile.message}`);
        }
        for (const kyc of form.kycRecords || []) {
          if (kyc.panNumber) {
            const p = validatePan(kyc.panNumber, kyc.partyRole);
            if (!p.formatValid) {
              draft.goToStep(1);
              throw new Error(`${kyc.partyLabel || kyc.partyRole} PAN: ${p.message}`);
            }
          }
          if (kyc.partyRole !== 'FIRM_COMPANY' && kyc.aadhaarNumber) {
            const a = validateAadhaarLast4(kyc.aadhaarNumber);
            if (!a.valid) {
              draft.goToStep(1);
              throw new Error(`${kyc.partyLabel || kyc.partyRole} Aadhaar: ${a.message}`);
            }
          }
        }
        for (const g of form.gstRecords || []) {
          if (g.gstin) {
            const gstCheck = validateGstin(g.gstin);
            if (!gstCheck.valid) {
              draft.goToStep(3);
              throw new Error(gstCheck.message);
            }
          }
        }
      }

      const settled = await draft.beforeManualSave();
      const targetId = settled.targetId;
      const basePayload = buildProposalPayload(
        formRef.current,
        recordStatus,
        recordStatus === 'ACTIVE' && existing?.recordStatus !== 'DRAFT' ? existing?.status : ''
      );

      const payload = {
        ...basePayload,
        ...(targetId
          ? { version: settled.version }
          : { propertyIds: formRef.current.selectedProperties.map((p) => p.id) }),
      };

      const saved = targetId
        ? await proposalsApi.update(targetId, payload)
        : await proposalsApi.create(payload);

      return { saved, redirectAfter };
    },
    onSuccess: ({ saved, redirectAfter }) => {
      draft.handleManualSaveSuccess(saved);
      setVersion(saved.version);
      setLoadedRecordStatus(saved.recordStatus);
      queryClient.invalidateQueries({ queryKey: ['proposals'] });
      queryClient.invalidateQueries({ queryKey: ['proposal', saved.id] });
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
    if (effectiveTargetId) {
      try {
        await proposalsApi.linkProperty(effectiveTargetId, { propertyId: prop.id });
        toast.success(`Linked ${prop.propertyNumber}.`);
        queryClient.invalidateQueries({ queryKey: ['proposal', effectiveTargetId] });
      } catch (err) {
        toast.error(extractApiError(err));
        return;
      }
      setForm((f) => {
        const next = { ...f, selectedProperties: [...f.selectedProperties, prop] };
        draft.syncCompletedSteps(computeProposalStepCompletion(next));
        return next;
      });
    } else {
      updateForm((f) => ({ ...f, selectedProperties: [...f.selectedProperties, prop] }));
    }
  };

  const handleUnlinkProperty = async (propId) => {
    if (effectiveTargetId) {
      try {
        await proposalsApi.unlinkProperty(effectiveTargetId, propId);
        toast.success('Property unlinked (master property record preserved).');
        queryClient.invalidateQueries({ queryKey: ['proposal', effectiveTargetId] });
      } catch (err) {
        toast.error(extractApiError(err));
        return;
      }
      setForm((f) => {
        const next = {
          ...f,
          selectedProperties: f.selectedProperties.filter((p) => p.id !== propId),
        };
        draft.syncCompletedSteps(computeProposalStepCompletion(next));
        return next;
      });
    } else {
      updateForm((f) => ({
        ...f,
        selectedProperties: f.selectedProperties.filter((p) => p.id !== propId),
      }));
    }
  };

  const handleDiscardDraft = async () => {
    try {
      await draft.discardDraft();
      setDiscardOpen(false);
      hydratedRecordIdRef.current = null;
      setLoadedRecordStatus(null);
      setVersion(1);
      setForm(INITIAL_FORM);
      queryClient.invalidateQueries({ queryKey: ['proposals'] });
      toast.success('Unfinished draft discarded.');
      if (isEdit) {
        navigate('/proposals/new', { replace: true });
      }
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to discard draft.'));
    }
  };

  if (Boolean(fetchTargetId) && loadingProp) return <LoadingSkeleton rows={10} />;

  const firmKycRow = form.kycRecords.find((k) => k.partyRole === 'FIRM_COMPANY') || {};
  const canDiscardDraft =
    draft.canAutoSave && Boolean(effectiveTargetId || draft.saveState === 'saved');

  const stepperSteps = STEP_DEFINITIONS.map((def, idx) => ({
    ...def,
    completed: isHydratingRecord
      ? Boolean(draft.persistedCompleted[idx])
      : Boolean(liveStepCompletion[idx]),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title={isEdit ? `Edit Loan Proposal ${existing?.proposalNumber || ''}` : 'Create Loan Proposal'}
        subtitle="Contains strictly the Page 1 and Page 2 fields from the RPRG Loan Proposal Form."
        breadcrumbs={[
          { label: 'Loan Proposals', to: '/proposals' },
          { label: isEdit ? existing?.proposalNumber || 'Edit' : 'Create Proposal' },
        ]}
        actions={
          <>
            {canDiscardDraft && (
              <Button variant="ghost" onClick={() => setDiscardOpen(true)}>
                <Trash2 className="w-4 h-4 text-danger" />
                Discard Draft
              </Button>
            )}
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

      <FormStepper
        eyebrow="LOAN PROPOSAL"
        steps={stepperSteps}
        currentStep={step}
        onStepSelect={(idx) => draft.goToStep(idx)}
        statusSlot={
          <DraftStatusIndicator
            saveState={draft.saveState}
            saveError={draft.saveError}
            onRetry={draft.retryAutoSave}
          />
        }
      />

      {/* Step Content */}
      <div className="bg-surface border border-line rounded-xl p-6 space-y-6">
        {step === 0 && (
          <div className="space-y-6">
            <h2 className="section-title text-ink-primary">
              Step 1 — Date, Borrower &amp; Reference Details (Page 1)
            </h2>
            <div className="max-w-xs">
              <Input
                label="Date"
                type="date"
                value={form.proposalDate}
                onChange={(e) => updateForm((f) => ({ ...f, proposalDate: e.target.value }))}
              />
            </div>

            <div className="p-4 rounded-xl border border-line bg-surface-secondary">
              <PartyFields
                title="Borrower Name & Address / Mobile No. / Email Id"
                requiredName
                value={form.borrower}
                onChange={(borrower) => updateForm((f) => ({ ...f, borrower }))}
              />
            </div>

            <div className="p-4 rounded-xl border border-line bg-surface-secondary">
              <PartyFields
                title="Reference Name & Address / Mobile No. / Email Id"
                value={form.reference}
                onChange={(reference) => updateForm((f) => ({ ...f, reference }))}
              />
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-4">
            <h2 className="section-title text-ink-primary">Step 2 — KYC Documents (Page 1)</h2>
            <KYCMatrix
              records={form.kycRecords}
              onChange={(kycRecords) => updateForm((f) => ({ ...f, kycRecords }))}
            />
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <h2 className="section-title text-ink-primary">Step 3 — Income Tax Returns (ITR) (Page 1)</h2>
            <ITRMatrix
              compact
              records={form.itrRecords}
              onChange={(itrRecords) => updateForm((f) => ({ ...f, itrRecords }))}
            />
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <h2 className="section-title text-ink-primary">
              Step 4 — Nature of Loan, GST Details &amp; Notes (Page 1)
            </h2>
            <div className="max-w-md">
              <Select
                label="Nature of Loan"
                placeholder="Select Nature of Loan"
                value={form.loanTypeId}
                onChange={(e) => updateForm((f) => ({ ...f, loanTypeId: e.target.value }))}
                options={loanTypes.map((l) => ({ value: l._id, label: l.label }))}
              />
            </div>

            <div className="p-4 rounded-xl border border-line bg-surface-secondary space-y-3">
              <h3 className="text-sm font-semibold">GST Details</h3>
              {form.gstRecords.map((g, idx) => {
                const gstValidation = validateGstin(g.gstin || '', {
                  businessPan: firmKycRow.panNumber || '',
                  businessPanMasked: firmKycRow.panMasked || '',
                });
                return (
                  <div key={idx} className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <Select
                      label="GST Status"
                      value={g.registrationStatus}
                      onChange={(e) => {
                        const next = [...form.gstRecords];
                        next[idx] = { ...g, registrationStatus: e.target.value };
                        updateForm((f) => ({ ...f, gstRecords: next }));
                      }}
                      options={INFORMATION_STATUS_OPTIONS}
                    />
                    <div>
                      <Input
                        label="GSTIN"
                        maxLength={15}
                        value={g.gstin || ''}
                        onChange={(e) => {
                          const next = [...form.gstRecords];
                          next[idx] = { ...g, gstin: normalizeGstin(e.target.value).slice(0, 15) };
                          updateForm((f) => ({ ...f, gstRecords: next }));
                        }}
                        placeholder="e.g. 36AABCT9999K1ZC"
                        className={
                          gstValidation.severity === 'error'
                            ? 'border-danger focus:border-danger uppercase font-mono'
                            : 'uppercase font-mono'
                        }
                      />
                      {gstValidation.valid && !gstValidation.isEmpty && (
                        <ValidationFeedback severity="success" message={gstValidation.message} />
                      )}
                      {gstValidation.panMismatch && (
                        <ValidationFeedback severity="warning" message={gstValidation.warningMessage} />
                      )}
                      {!gstValidation.valid && (
                        <ValidationFeedback severity="error" message={gstValidation.message} />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <Textarea
              label="Notes"
              rows={4}
              value={form.notes}
              onChange={(e) => updateForm((f) => ({ ...f, notes: e.target.value }))}
            />
          </div>
        )}

        {step === 4 && (
          <div className="space-y-4">
            <h2 className="section-title text-ink-primary">Step 5 — Loan Details Table (Page 2)</h2>
            <p className="text-xs text-ink-secondary">
              Record loan details (Nature of loan, Loan amount, EMI, Bank, Remarks). Leave EMI blank if unknown.
            </p>
            <LoanDetailsTable
              loans={form.existingLoans}
              banks={banks}
              onChange={(existingLoans) => updateForm((f) => ({ ...f, existingLoans }))}
            />
          </div>
        )}

        {step === 5 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="section-title text-ink-primary">
                  Step 6 — Property Details, Card Value, Market Value &amp; Loan Amount Required (Page 2)
                </h2>
                <p className="text-xs text-ink-secondary">
                  Link Property Detail records to populate Property Details, Card Value, and Market Value.
                </p>
              </div>
              {effectiveTargetId && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => navigate(`/properties/new?linkToProposalId=${effectiveTargetId}`)}
                >
                  <Building2 className="w-4 h-4" />
                  Register New Property
                </Button>
              )}
            </div>

            <div className="max-w-md">
              <CurrencyInput
                label="Loan amount required"
                value={form.requestedLoanAmount}
                onChange={(requestedLoanAmount) =>
                  updateForm((f) => ({ ...f, requestedLoanAmount }))
                }
              />
            </div>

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
              onChange={(e) => updateForm((f) => ({ ...f, promoterBorrowerDetails: e.target.value }))}
              placeholder="Details of the promoter / borrower..."
            />
          </div>
        )}

        {step === 7 && (
          <div className="space-y-4">
            <h2 className="section-title text-ink-primary">Step 8 — Nature of the Loan (Page 2)</h2>
            <Textarea
              label="Nature of the Loan"
              rows={8}
              value={form.natureOfLoanNarrative}
              onChange={(e) => updateForm((f) => ({ ...f, natureOfLoanNarrative: e.target.value }))}
              placeholder="Nature of the loan..."
            />
            {!form.borrower.name?.trim() && (
              <div className="p-3 rounded-xl bg-warning-bg border border-warning/30 text-xs text-warning">
                Borrower name is missing. You can save as Draft now, or fill in Step 1 before saving as an Active Proposal.
              </div>
            )}
          </div>
        )}

        {/* Step Navigation Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-line">
          <Button
            variant="secondary"
            disabled={step === 0}
            onClick={() => draft.goToStep(Math.max(0, step - 1))}
          >
            <ChevronLeft className="w-4 h-4" />
            Previous Step
          </Button>
          <span className="text-xs text-ink-muted tabular-nums">
            Step {step + 1} of {STEP_DEFINITIONS.length}
          </span>
          {step < STEP_DEFINITIONS.length - 1 ? (
            <Button
              variant="secondary"
              onClick={() => draft.goToStep(Math.min(STEP_DEFINITIONS.length - 1, step + 1))}
            >
              Next Step
              <ChevronRight className="w-4 h-4" />
            </Button>
          ) : (
            <div className="flex items-center gap-2">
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
          )}
        </div>
      </div>

      <ConfirmationDialog
        open={discardOpen}
        onClose={() => setDiscardOpen(false)}
        onConfirm={handleDiscardDraft}
        title="Discard Unfinished Draft?"
        message="This will delete the unfinished draft and clear your saved progress across all steps. This cannot be undone."
        confirmLabel="Discard Draft"
        loading={draft.discarding}
      />

      <Dialog
        open={Boolean(conflictInfo)}
        onClose={() => setConflictInfo(null)}
        title="Concurrent Edit Conflict (HTTP 409)"
        description={conflictInfo?.message}
      >
        <div className="space-y-4">
          <div className="p-3 rounded-xl bg-warning-bg border border-warning/40 text-xs text-warning flex items-start gap-2">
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
                hydratedRecordIdRef.current = null;
                await queryClient.invalidateQueries({ queryKey: ['proposal', fetchTargetId] });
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

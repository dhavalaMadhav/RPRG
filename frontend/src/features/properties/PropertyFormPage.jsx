import { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Save, AlertTriangle, CheckCircle2, Trash2 } from 'lucide-react';
import { propertiesApi } from '../../services/properties.api.js';
import { proposalsApi } from '../../services/proposals.api.js';
import { mastersApi } from '../../services/masters.api.js';
import { extractApiError } from '../../services/apiClient.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { TRANSACTION_TYPE_OPTIONS } from '../../constants/index.js';
import { PageHeader } from '../../components/shared/PageHeader.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input, Select, Textarea } from '../../components/ui/FormControls.jsx';
import { CurrencyInput } from '../../components/ui/CurrencyInput.jsx';
import { ConfirmationDialog, Dialog } from '../../components/ui/Dialog.jsx';
import { LoadingSkeleton } from '../../components/ui/FeedbackStates.jsx';
import { FormStepper } from '../../components/shared/FormStepper.jsx';
import { DraftStatusIndicator } from '../../components/shared/DraftStatusIndicator.jsx';
import { OwnerFields, PartyFields } from '../../components/forms/PartyFields.jsx';
import { SurveyParcelTable } from '../../components/forms/SurveyParcelTable.jsx';
import { DocumentStatusSelector } from '../../components/forms/DocumentStatusSelector.jsx';
import { DuplicateDetectionDialog } from '../../components/forms/DuplicateDetectionDialog.jsx';
import { useFormDraftProgress } from '../../hooks/useFormDraftProgress.js';
import { toDateInputValue, formatINR } from '../../utils/format.js';
import { validateIndianMobile } from '../../utils/indianValidators.js';

const SECTIONS = [
  { key: 'sec-a', id: 'sec-a', label: 'Date', shortLabel: 'Date', title: 'Date' },
  { key: 'sec-b', id: 'sec-b', label: 'Owner Details', shortLabel: 'Owner', title: 'Owner Details' },
  { key: 'sec-c', id: 'sec-c', label: 'Reference Details', shortLabel: 'Reference', title: 'Reference Details' },
  { key: 'sec-d', id: 'sec-d', label: 'Land & Survey', shortLabel: 'Parcels', title: 'Land & Survey Details' },
  { key: 'sec-e', id: 'sec-e', label: 'Title & Zone', shortLabel: 'Title', title: 'Title, Transaction & Land Use' },
  { key: 'sec-f', id: 'sec-f', label: 'Agreements', shortLabel: 'Agreements', title: 'Any Third Party Agreements' },
  { key: 'sec-g', id: 'sec-g', label: 'Court Cases', shortLabel: 'Court', title: 'Court Cases' },
  { key: 'sec-h', id: 'sec-h', label: 'Valuation', shortLabel: 'Valuation', title: 'Property Valuation' },
  { key: 'sec-i', id: 'sec-i', label: 'Issues & Notes', shortLabel: 'Notes', title: 'Other Issues & General Notes' },
  { key: 'sec-j', id: 'sec-j', label: 'Land Mark', shortLabel: 'Landmark', title: 'Land Mark Of Property' },
  { key: 'sec-k', id: 'sec-k', label: 'Review & Save', shortLabel: 'Review', title: 'Review & Save' },
];

const INITIAL_FORM = {
  propertyDate: toDateInputValue(new Date()),
  description: '',
  owners: [{ name: '', mobile: '', email: '', fullAddressText: '' }],
  reference: { name: '', mobile: '', email: '', fullAddressText: '' },
  parcels: [
    {
      propertyDetails: '',
      extent: '',
      extentUnit: 'ACRES',
      surveyNumber: '',
      stateId: null,
      districtId: null,
      mandalId: null,
      villageId: null,
    },
  ],
  titleDetails: '',
  transactionType: '',
  transactionOtherDetails: '',
  landUseId: '',
  thirdPartyAgreements: { status: 'NOT_PROVIDED', entries: [] },
  courtCases: { status: 'NOT_PROVIDED', entries: [] },
  valuations: {
    ownerRate: { amount: '' },
    cardValue: { amount: '' },
    marketValue: { amount: '' },
  },
  otherIssues: '',
  generalNotes: '',
  landmark: '',
  recordStatus: 'ACTIVE',
  duplicateOverrideReason: '',
};

function computePropertyStepCompletion(f) {
  return [
    Boolean(f.propertyDate),
    (f.owners || []).some((o) => Boolean(o.name?.trim())),
    Boolean(f.reference?.name?.trim()),
    (f.parcels || []).some((p) => Boolean(p.propertyDetails?.trim() || p.surveyNumber?.trim())),
    Boolean(f.titleDetails?.trim() || f.transactionType || f.landUseId),
    Boolean(f.thirdPartyAgreements?.status && f.thirdPartyAgreements.status !== 'NOT_PROVIDED'),
    Boolean(f.courtCases?.status && f.courtCases.status !== 'NOT_PROVIDED'),
    Boolean(
      f.valuations?.ownerRate?.amount ||
        f.valuations?.cardValue?.amount ||
        f.valuations?.marketValue?.amount
    ),
    Boolean(f.otherIssues?.trim() || f.generalNotes?.trim()),
    Boolean(f.landmark?.trim()),
    false,
  ];
}

function buildPropertyPayload(formState, targetStatus, overrideReason = '') {
  return {
    propertyDate: formState.propertyDate,
    description: formState.parcels?.[0]?.propertyDetails?.trim() || formState.description || '',
    owners: (formState.owners || [])
      .filter((o) => o.name?.trim())
      .map(({ partyId, updateParty, name, mobile, email, fullAddressText }) => {
        const mob = validateIndianMobile(mobile || '');
        return {
          ...(partyId ? { partyId, updateParty } : {}),
          name,
          mobile: mob.valid && mob.normalized ? mob.normalized : mobile,
          email,
          fullAddressText,
        };
      }),
    reference: formState.reference?.name?.trim()
      ? (() => {
          const refMob = validateIndianMobile(formState.reference.mobile || '');
          return {
            ...(formState.reference.partyId
              ? { partyId: formState.reference.partyId, updateParty: formState.reference.updateParty }
              : {}),
            name: formState.reference.name,
            mobile:
              refMob.valid && refMob.normalized ? refMob.normalized : formState.reference.mobile,
            email: formState.reference.email,
            fullAddressText: formState.reference.fullAddressText,
          };
        })()
      : null,
    parcels: formState.parcels,
    titleDetails: formState.titleDetails,
    transactionType: formState.transactionType,
    transactionOtherDetails:
      formState.transactionType === 'OTHERS' ? formState.transactionOtherDetails : '',
    landUseId: formState.landUseId || null,
    thirdPartyAgreements: { status: formState.thirdPartyAgreements.status, entries: [] },
    courtCases: { status: formState.courtCases.status, entries: [] },
    valuations: {
      ownerRate: { amount: formState.valuations.ownerRate.amount || null },
      cardValue: { amount: formState.valuations.cardValue.amount || null },
      marketValue: { amount: formState.valuations.marketValue.amount || null },
    },
    otherIssuesStatus: formState.otherIssues?.trim() ? 'YES' : 'NOT_PROVIDED',
    otherIssues: formState.otherIssues,
    generalNotes: formState.generalNotes,
    landmark: formState.landmark,
    recordStatus: targetStatus,
    duplicateOverrideReason: overrideReason || formState.duplicateOverrideReason,
  };
}

export function PropertyFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const returnProposalId = searchParams.get('linkToProposalId');
  const queryClient = useQueryClient();
  const toast = useToast();
  const { user } = useAuth();

  const [form, setForm] = useState(INITIAL_FORM);
  const [version, setVersion] = useState(1);
  const [dupCandidates, setDupCandidates] = useState([]);
  const [dupOpen, setDupOpen] = useState(false);
  const [conflictInfo, setConflictInfo] = useState(null);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [loadedRecordStatus, setLoadedRecordStatus] = useState(null);

  const formRef = useRef(form);
  formRef.current = form;
  const hydratedRecordIdRef = useRef(null);
  const restoredScrollDoneRef = useRef(false);

  const handleDraftSaved = useCallback((saved) => {
    setVersion(saved.version);
    setLoadedRecordStatus(saved.recordStatus);
    setForm((prev) => {
      let namedIdx = 0;
      const nextOwners = (prev.owners || []).map((owner) => {
        if (!owner.name?.trim()) return owner;
        const srvOwner = saved.owners?.[namedIdx];
        namedIdx += 1;
        const srvPartyId = srvOwner?.partyId?._id || srvOwner?.partyId;
        if (!srvPartyId) return owner;
        return { ...owner, partyId: srvPartyId, updateParty: true };
      });
      const srvRefId = saved.referencePartyId?._id || saved.referencePartyId;
      return {
        ...prev,
        owners: nextOwners,
        reference:
          prev.reference?.name?.trim() && srvRefId
            ? { ...prev.reference, partyId: srvRefId, updateParty: true }
            : prev.reference,
      };
    });
  }, []);

  const recordScope = id || (returnProposalId ? `new:link:${returnProposalId}` : 'new');

  const draft = useFormDraftProgress({
    userId: user?.id,
    formType: 'property',
    routeRecordId: id || null,
    recordScope,
    totalSteps: SECTIONS.length,
    loadedRecordStatus,
    serializeDraft: () => buildPropertyPayload(formRef.current, 'DRAFT'),
    saveDraftApi: async (draftId, payload, expectedVersion) => {
      if (draftId) {
        return propertiesApi.update(draftId, { ...payload, version: expectedVersion });
      }
      return propertiesApi.create(payload);
    },
    discardDraftApi: (draftId) => propertiesApi.discardDraft(draftId),
    onDraftSaved: handleDraftSaved,
  });

  const activeSectionIdx = draft.step;
  const effectiveTargetId = id || draft.activeDraftId;
  const fetchTargetId = id || draft.restoredDraftId;

  const {
    data: existing,
    isLoading: loadingProp,
    isError: fetchError,
  } = useQuery({
    queryKey: ['property', fetchTargetId],
    queryFn: () => propertiesApi.get(fetchTargetId),
    enabled: Boolean(fetchTargetId),
    retry: false,
  });

  const { data: landUses = [] } = useQuery({
    queryKey: ['masters', 'LAND_USE'],
    queryFn: () => mastersApi.listByCategory('LAND_USE'),
  });

  // Invalidate stale restored draft references (missing/archived/already submitted)
  useEffect(() => {
    if (!isEdit && draft.restoredDraftId && (fetchError || (existing && existing.recordStatus !== 'DRAFT'))) {
      hydratedRecordIdRef.current = null;
      draft.invalidateStaleRestoredDraft();
      setForm(INITIAL_FORM);
    }
  }, [draft, existing, fetchError, isEdit]);

  useEffect(() => {
    if (!existing) return;
    if (!isEdit && existing.recordStatus !== 'DRAFT') return;
    if (hydratedRecordIdRef.current === existing.id) return;

    hydratedRecordIdRef.current = existing.id;
    setVersion(existing.version);
    setLoadedRecordStatus(existing.recordStatus);
    draft.syncServerVersion(existing.version, existing.id);

    setForm({
      propertyDate: toDateInputValue(existing.propertyDate),
      description: existing.description || '',
      owners:
        existing.owners?.length > 0
          ? existing.owners.map((o) => ({
              partyId: o.partyId?._id,
              updateParty: true,
              name: o.partyId?.name || '',
              mobile: o.partyId?.mobile || '',
              email: o.partyId?.email || '',
              fullAddressText: o.partyId?.fullAddressText || '',
            }))
          : INITIAL_FORM.owners,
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
      parcels:
        existing.parcels?.length > 0
          ? existing.parcels.map((p) => ({
              propertyDetails: p.propertyDetails || existing.description || '',
              extent: p.extent || '',
              extentUnit: p.extentUnit || 'ACRES',
              surveyNumber: p.surveyNumber || '',
              stateId: p.stateId || null,
              districtId: p.districtId || null,
              mandalId: p.mandalId || null,
              villageId: p.villageId || null,
            }))
          : INITIAL_FORM.parcels,
      titleDetails: existing.titleDetails || '',
      transactionType: existing.transactionType || '',
      transactionOtherDetails: existing.transactionOtherDetails || '',
      landUseId: existing.landUseId || '',
      thirdPartyAgreements: {
        status: existing.thirdPartyAgreements?.status || 'NOT_PROVIDED',
        entries: [],
      },
      courtCases: {
        status: existing.courtCases?.status || 'NOT_PROVIDED',
        entries: [],
      },
      valuations: {
        ownerRate: { amount: existing.valuations?.ownerRate?.amount ?? '' },
        cardValue: { amount: existing.valuations?.cardValue?.amount ?? '' },
        marketValue: { amount: existing.valuations?.marketValue?.amount ?? '' },
      },
      otherIssues: existing.otherIssues || '',
      generalNotes: existing.generalNotes || '',
      landmark: existing.landmark || '',
      recordStatus: existing.recordStatus || 'ACTIVE',
      duplicateOverrideReason: existing.duplicateOverrideReason || '',
    });
  }, [draft, existing, isEdit]);

  const isHydratingRecord =
    Boolean(fetchTargetId) && (loadingProp || (Boolean(existing) && hydratedRecordIdRef.current !== existing?.id));
  const liveStepCompletion = computePropertyStepCompletion(form);

  useEffect(() => {
    if (isHydratingRecord) return;
    draft.syncCompletedSteps(liveStepCompletion);
  }, [draft, isHydratingRecord, liveStepCompletion]);

  // After restoring a draft/edit step > 0 on mount, scroll cleanly to that section once
  useEffect(() => {
    if (isHydratingRecord || restoredScrollDoneRef.current) return;
    restoredScrollDoneRef.current = true;
    if (activeSectionIdx > 0 && SECTIONS[activeSectionIdx]) {
      const target = document.getElementById(SECTIONS[activeSectionIdx].id);
      target?.scrollIntoView?.({ behavior: 'auto', block: 'start' });
    }
  }, [activeSectionIdx, isHydratingRecord]);

  const updateForm = useCallback(
    (updater) => {
      setForm((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
        draft.markDirty(computePropertyStepCompletion(next));
        return next;
      });
    },
    [draft]
  );

  const saveMut = useMutation({
    mutationFn: async ({ targetStatus, overrideReason = '' }) => {
      const settled = await draft.beforeManualSave();
      const targetId = settled.targetId;
      const payload = buildPropertyPayload(formRef.current, targetStatus, overrideReason);
      if (targetId) {
        return propertiesApi.update(targetId, { ...payload, version: settled.version });
      }
      return propertiesApi.create(payload);
    },
    onSuccess: async (saved) => {
      draft.handleManualSaveSuccess(saved);
      setVersion(saved.version);
      setLoadedRecordStatus(saved.recordStatus);
      queryClient.invalidateQueries({ queryKey: ['properties'] });
      queryClient.invalidateQueries({ queryKey: ['property', saved.id] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });

      if (!isEdit && returnProposalId && saved.recordStatus === 'ACTIVE') {
        try {
          await proposalsApi.linkProperty(returnProposalId, { propertyId: saved.id });
          toast.success(`Property ${saved.propertyNumber} registered and linked to proposal.`);
          navigate(`/proposals/${returnProposalId}/edit`);
          return;
        } catch {
          // Fall through to property detail
        }
      }
      toast.success(
        saved.recordStatus === 'DRAFT'
          ? `Draft ${saved.propertyNumber} saved.`
          : `Property ${saved.propertyNumber} saved successfully.`
      );
      navigate(`/properties/${saved.id}`);
    },
    onError: (err) => {
      if (err?.response?.status === 409 && err?.response?.data?.error?.code === 'VERSION_CONFLICT') {
        setConflictInfo({
          currentVersion: err.response.data.currentVersion,
          message: err.response.data.error.message,
        });
        return;
      }
      toast.error(extractApiError(err, 'Unable to save property.'));
    },
  });

  const handleSave = async (targetStatus) => {
    if (targetStatus === 'ACTIVE') {
      for (let i = 0; i < (form.owners || []).length; i++) {
        const mob = validateIndianMobile(form.owners[i]?.mobile || '');
        if (form.owners[i]?.mobile && !mob.valid) {
          draft.goToStep(1);
          document.getElementById('sec-b')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          toast.error(`Owner #${i + 1} mobile: ${mob.message}`);
          return;
        }
      }
      if (form.reference?.mobile) {
        const refMob = validateIndianMobile(form.reference.mobile);
        if (!refMob.valid) {
          draft.goToStep(2);
          document.getElementById('sec-c')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          toast.error(`Reference mobile: ${refMob.message}`);
          return;
        }
      }
    }

    if (targetStatus === 'ACTIVE' && !effectiveTargetId) {
      try {
        const candidates = await propertiesApi.duplicateCheck({
          parcels: form.parcels,
          owners: form.owners,
        });
        if (candidates.length > 0 && !form.duplicateOverrideReason) {
          setDupCandidates(candidates);
          setDupOpen(true);
          return;
        }
      } catch {
        // Proceed if duplicate check fails transiently
      }
    }
    saveMut.mutate({ targetStatus });
  };

  const handleDiscardDraft = async () => {
    try {
      await draft.discardDraft();
      setDiscardOpen(false);
      hydratedRecordIdRef.current = null;
      setLoadedRecordStatus(null);
      setVersion(1);
      setForm(INITIAL_FORM);
      queryClient.invalidateQueries({ queryKey: ['properties'] });
      toast.success('Unfinished draft discarded.');
      if (isEdit) {
        navigate('/properties/new', { replace: true });
      }
    } catch (err) {
      toast.error(extractApiError(err, 'Unable to discard draft.'));
    }
  };

  if (Boolean(fetchTargetId) && loadingProp) return <LoadingSkeleton rows={10} />;

  const canDiscardDraft =
    draft.canAutoSave && Boolean(effectiveTargetId || draft.saveState === 'saved');

  const stepperSections = SECTIONS.map((s, idx) => ({
    ...s,
    completed: isHydratingRecord
      ? Boolean(draft.persistedCompleted[idx])
      : Boolean(liveStepCompletion[idx]),
  }));

  return (
    <div className="space-y-6">
      <PageHeader
        title={isEdit ? `Edit Property ${existing?.propertyNumber || ''}` : 'Register Property'}
        subtitle="Contains strictly the fields from the RPRG Property Detail sheet. Save as Draft anytime."
        breadcrumbs={[
          { label: 'Properties', to: '/properties' },
          { label: isEdit ? existing?.propertyNumber || 'Edit' : 'Register Property' },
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
              onClick={() => handleSave('DRAFT')}
            >
              Save Draft
            </Button>
            <Button loading={saveMut.isPending} onClick={() => handleSave('ACTIVE')}>
              <Save className="w-4 h-4" />
              Save Property
            </Button>
          </>
        }
      />

      <FormStepper
        eyebrow="PROPERTY REGISTRATION"
        stepUnit="Section"
        steps={stepperSections}
        currentStep={activeSectionIdx}
        onStepSelect={(idx, sec) => {
          draft.goToStep(idx);
          document.getElementById(sec.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
        statusSlot={
          <DraftStatusIndicator
            saveState={draft.saveState}
            saveError={draft.saveError}
            onRetry={draft.retryAutoSave}
          />
        }
      />

      <div className="space-y-6">
          {/* Section A */}
          <section id="sec-a" onFocus={() => draft.goToStep(0)} className="scroll-mt-24 bg-surface border border-line rounded-xl p-6 space-y-4">
            <h2 className="section-title text-ink-primary">Section A — Date</h2>
            <div className="max-w-xs">
              <Input
                label="Date"
                type="date"
                value={form.propertyDate}
                onChange={(e) => updateForm((f) => ({ ...f, propertyDate: e.target.value }))}
              />
            </div>
          </section>

          {/* Section B */}
          <section id="sec-b" onFocus={() => draft.goToStep(1)} className="scroll-mt-24 bg-surface border border-line rounded-xl p-6 space-y-4">
            <h2 className="section-title text-ink-primary">
              Section B — Owner / Contact No. / Email ID / Address
            </h2>
            <OwnerFields
              owners={form.owners}
              onChange={(owners) => updateForm((f) => ({ ...f, owners }))}
            />
          </section>

          {/* Section C */}
          <section id="sec-c" onFocus={() => draft.goToStep(2)} className="scroll-mt-24 bg-surface border border-line rounded-xl p-6 space-y-4">
            <h2 className="section-title text-ink-primary">
              Section C — Reference Name / Contact No. / Email ID / Address
            </h2>
            <PartyFields
              value={form.reference}
              onChange={(reference) => updateForm((f) => ({ ...f, reference }))}
            />
          </section>

          {/* Section D */}
          <section id="sec-d" onFocus={() => draft.goToStep(3)} className="scroll-mt-24 bg-surface border border-line rounded-xl p-6 space-y-4">
            <h2 className="section-title text-ink-primary">
              Section D — Property Details, Extent, Sy. No., Village, Mandal/Taluq &amp; District
            </h2>
            <SurveyParcelTable
              parcels={form.parcels}
              onChange={(parcels) => updateForm((f) => ({ ...f, parcels }))}
            />
          </section>

          {/* Section E */}
          <section id="sec-e" onFocus={() => draft.goToStep(4)} className="scroll-mt-24 bg-surface border border-line rounded-xl p-6 space-y-4">
            <h2 className="section-title text-ink-primary">
              Section E — Title, Sale / Dev. / Others &amp; Nature of Land use / zone
            </h2>
            <Textarea
              label="Title"
              rows={3}
              value={form.titleDetails}
              onChange={(e) => updateForm((f) => ({ ...f, titleDetails: e.target.value }))}
              placeholder="Title details..."
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Select
                label="Sale / Dev. / Others"
                placeholder="Select option"
                value={form.transactionType}
                onChange={(e) => updateForm((f) => ({ ...f, transactionType: e.target.value }))}
                options={TRANSACTION_TYPE_OPTIONS}
              />
              <Select
                label="Nature of Land use / zone"
                placeholder="Select land use / zone"
                value={form.landUseId}
                onChange={(e) => updateForm((f) => ({ ...f, landUseId: e.target.value }))}
                options={landUses.map((l) => ({ value: l._id, label: l.label }))}
              />
            </div>
            {form.transactionType === 'OTHERS' && (
              <Input
                label="Others — Specify"
                value={form.transactionOtherDetails}
                onChange={(e) => updateForm((f) => ({ ...f, transactionOtherDetails: e.target.value }))}
              />
            )}
          </section>

          {/* Section F */}
          <section id="sec-f" onFocus={() => draft.goToStep(5)} className="scroll-mt-24 bg-surface border border-line rounded-xl p-6 space-y-4">
            <h2 className="section-title text-ink-primary">
              Section F — Any Third Party Agreements
            </h2>
            <DocumentStatusSelector
              label="Any Third Party Agreements"
              value={form.thirdPartyAgreements.status}
              onChange={(status) =>
                updateForm((f) => ({
                  ...f,
                  thirdPartyAgreements: { status, entries: [] },
                }))
              }
            />
          </section>

          {/* Section G */}
          <section id="sec-g" onFocus={() => draft.goToStep(6)} className="scroll-mt-24 bg-surface border border-line rounded-xl p-6 space-y-4">
            <h2 className="section-title text-ink-primary">Section G — Court Cases</h2>
            <DocumentStatusSelector
              label="Court Cases"
              value={form.courtCases.status}
              onChange={(status) =>
                updateForm((f) => ({
                  ...f,
                  courtCases: { status, entries: [] },
                }))
              }
            />
          </section>

          {/* Section H */}
          <section id="sec-h" onFocus={() => draft.goToStep(7)} className="scroll-mt-24 bg-surface border border-line rounded-xl p-6 space-y-4">
            <h2 className="section-title text-ink-primary">Section H — Property Valuation</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <CurrencyInput
                label="Owner Rate"
                value={form.valuations.ownerRate.amount}
                onChange={(amount) =>
                  updateForm((f) => ({
                    ...f,
                    valuations: { ...f.valuations, ownerRate: { amount } },
                  }))
                }
              />
              <CurrencyInput
                label="Card Value"
                value={form.valuations.cardValue.amount}
                onChange={(amount) =>
                  updateForm((f) => ({
                    ...f,
                    valuations: { ...f.valuations, cardValue: { amount } },
                  }))
                }
              />
              <CurrencyInput
                label="Market Value"
                value={form.valuations.marketValue.amount}
                onChange={(amount) =>
                  updateForm((f) => ({
                    ...f,
                    valuations: { ...f.valuations, marketValue: { amount } },
                  }))
                }
              />
            </div>
          </section>

          {/* Section I */}
          <section id="sec-i" onFocus={() => draft.goToStep(8)} className="scroll-mt-24 bg-surface border border-line rounded-xl p-6 space-y-4">
            <h2 className="section-title text-ink-primary">
              Section I — Any Other Issues &amp; General Notes
            </h2>
            <Input
              label="Any Other Issues"
              value={form.otherIssues}
              onChange={(e) => updateForm((f) => ({ ...f, otherIssues: e.target.value }))}
              placeholder="Specify any other issues or leave blank"
            />
            <Textarea
              label="General Notes"
              rows={5}
              value={form.generalNotes}
              onChange={(e) => updateForm((f) => ({ ...f, generalNotes: e.target.value }))}
              placeholder="General notes..."
            />
          </section>

          {/* Section J */}
          <section id="sec-j" onFocus={() => draft.goToStep(9)} className="scroll-mt-24 bg-surface border border-line rounded-xl p-6 space-y-4">
            <h2 className="section-title text-ink-primary">
              Section J — Land Mark Of Property
            </h2>
            <Input
              label="Land Mark Of Property"
              value={form.landmark}
              onChange={(e) => updateForm((f) => ({ ...f, landmark: e.target.value }))}
              placeholder="Nearby landmarks or approach road"
            />
          </section>

          {/* Section K — Review */}
          <section id="sec-k" onFocus={() => draft.goToStep(10)} className="scroll-mt-24 bg-surface border border-line rounded-xl p-6 space-y-4">
            <h2 className="section-title text-ink-primary flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-success" />
              Section K — Review &amp; Save
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm bg-surface-secondary p-4 rounded-xl border border-line">
              <div>
                <span className="text-ink-muted text-xs block">Property Details</span>
                <span className="font-medium">
                  {form.parcels?.[0]?.propertyDetails || 'Not provided'}
                </span>
              </div>
              <div>
                <span className="text-ink-muted text-xs block">Owners</span>
                <span className="font-medium">
                  {form.owners.map((o) => o.name).filter(Boolean).join(', ') || 'None'}
                </span>
              </div>
              <div>
                <span className="text-ink-muted text-xs block">Sy. No.</span>
                <span className="font-medium">
                  {form.parcels.map((p) => p.surveyNumber).filter(Boolean).join(', ') || 'None'}
                </span>
              </div>
              <div>
                <span className="text-ink-muted text-xs block">Owner Rate / Card Value / Market Value</span>
                <span className="font-medium tabular-nums">
                  {formatINR(form.valuations.ownerRate.amount)} /{' '}
                  {formatINR(form.valuations.cardValue.amount)} /{' '}
                  {formatINR(form.valuations.marketValue.amount)}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-3 pt-2">
              <Button variant="secondary" onClick={() => navigate(-1)}>
                Cancel
              </Button>
              <Button
                variant="secondary"
                loading={saveMut.isPending}
                onClick={() => handleSave('DRAFT')}
              >
                Save Draft
              </Button>
              <Button loading={saveMut.isPending} onClick={() => handleSave('ACTIVE')}>
                <Save className="w-4 h-4" />
                Save Property
              </Button>
            </div>
          </section>
      </div>

      <DuplicateDetectionDialog
        open={dupOpen}
        onClose={() => setDupOpen(false)}
        candidates={dupCandidates}
        allowUseExisting={Boolean(returnProposalId)}
        onUseExisting={async (existingProp) => {
          setDupOpen(false);
          if (returnProposalId) {
            await proposalsApi.linkProperty(returnProposalId, { propertyId: existingProp.id });
            toast.success(`Linked existing property ${existingProp.propertyNumber}.`);
            navigate(`/proposals/${returnProposalId}/edit`);
          }
        }}
        onContinueNew={(reason) => {
          setDupOpen(false);
          setForm((f) => ({ ...f, duplicateOverrideReason: reason }));
          saveMut.mutate({ targetStatus: 'ACTIVE', overrideReason: reason });
        }}
      />

      <ConfirmationDialog
        open={discardOpen}
        onClose={() => setDiscardOpen(false)}
        onConfirm={handleDiscardDraft}
        title="Discard Unfinished Draft?"
        message="This will delete the unfinished property draft and clear your saved progress. This cannot be undone."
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
              Server version is now <strong>v{conflictInfo?.currentVersion}</strong> while you were
              editing <strong>v{version}</strong>. Reload the latest version before reapplying your edits.
            </p>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setConflictInfo(null)}>
              Keep Editing Draft in Memory
            </Button>
            <Button
              onClick={async () => {
                setConflictInfo(null);
                hydratedRecordIdRef.current = null;
                await queryClient.invalidateQueries({ queryKey: ['property', fetchTargetId] });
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

import { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Save, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { propertiesApi } from '../../services/properties.api.js';
import { proposalsApi } from '../../services/proposals.api.js';
import { mastersApi } from '../../services/masters.api.js';
import { extractApiError } from '../../services/apiClient.js';
import { useToast } from '../../context/ToastContext.jsx';
import {
  EXTENT_UNIT_OPTIONS,
  TRANSACTION_TYPE_OPTIONS,
  VALUATION_BASIS_OPTIONS,
} from '../../constants/index.js';
import { PageHeader } from '../../components/shared/PageHeader.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Input, Select, Textarea } from '../../components/ui/FormControls.jsx';
import { CurrencyInput } from '../../components/ui/CurrencyInput.jsx';
import { Dialog } from '../../components/ui/Dialog.jsx';
import { LoadingSkeleton } from '../../components/ui/FeedbackStates.jsx';
import { OwnerFields, PartyFields } from '../../components/forms/PartyFields.jsx';
import { SurveyParcelTable } from '../../components/forms/SurveyParcelTable.jsx';
import { DocumentStatusSelector } from '../../components/forms/DocumentStatusSelector.jsx';
import { DuplicateDetectionDialog } from '../../components/forms/DuplicateDetectionDialog.jsx';
import { MapPicker } from '../../components/shared/MapPicker.jsx';
import { toDateInputValue, formatINR } from '../../utils/format.js';

const SECTIONS = [
  { id: 'sec-a', label: 'A. Basic Information' },
  { id: 'sec-b', label: 'B. Owner Details' },
  { id: 'sec-c', label: 'C. Reference Details' },
  { id: 'sec-d', label: 'D. Land & Survey Details' },
  { id: 'sec-e', label: 'E. Title & Transaction' },
  { id: 'sec-f', label: 'F. Third-Party Agreements' },
  { id: 'sec-g', label: 'G. Court Cases' },
  { id: 'sec-h', label: 'H. Property Valuation' },
  { id: 'sec-i', label: 'I. Other Issues & Notes' },
  { id: 'sec-j', label: 'J. Landmark' },
  { id: 'sec-k', label: 'K. Map & Location' },
  { id: 'sec-m', label: 'M. Review & Save' },
];

const EMPTY_VALUATION = {
  amount: '',
  basis: 'NOT_CONFIRMED',
  unit: '',
  valuationDate: '',
  sourceRemarks: '',
};

const INITIAL_FORM = {
  propertyDate: toDateInputValue(new Date()),
  description: '',
  propertyTypeId: '',
  owners: [{ name: '', mobile: '', email: '', fullAddressText: '', ownershipShare: '' }],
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
  landUseNotes: '',
  thirdPartyAgreements: { status: 'NOT_PROVIDED', entries: [] },
  courtCases: { status: 'NOT_PROVIDED', entries: [] },
  valuations: {
    ownerRate: { ...EMPTY_VALUATION },
    cardValue: { ...EMPTY_VALUATION },
    marketValue: { ...EMPTY_VALUATION },
  },
  otherIssuesStatus: 'NOT_PROVIDED',
  otherIssues: '',
  generalNotes: '',
  landmark: '',
  location: null,
  recordStatus: 'ACTIVE',
  duplicateOverrideReason: '',
};

export function PropertyFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const returnProposalId = searchParams.get('linkToProposalId');
  const queryClient = useQueryClient();
  const toast = useToast();

  const [form, setForm] = useState(INITIAL_FORM);
  const [version, setVersion] = useState(1);
  const [dupCandidates, setDupCandidates] = useState([]);
  const [dupOpen, setDupOpen] = useState(false);
  const [conflictInfo, setConflictInfo] = useState(null);
  const [activeSection, setActiveSection] = useState('sec-a');

  const { data: existing, isLoading: loadingProp } = useQuery({
    queryKey: ['property', id],
    queryFn: () => propertiesApi.get(id),
    enabled: isEdit,
  });

  const { data: propTypes = [] } = useQuery({
    queryKey: ['masters', 'PROPERTY_TYPE'],
    queryFn: () => mastersApi.listByCategory('PROPERTY_TYPE'),
  });
  const { data: landUses = [] } = useQuery({
    queryKey: ['masters', 'LAND_USE'],
    queryFn: () => mastersApi.listByCategory('LAND_USE'),
  });

  useEffect(() => {
    if (existing) {
      setVersion(existing.version);
      setForm({
        propertyDate: toDateInputValue(existing.propertyDate),
        description: existing.description || '',
        propertyTypeId: existing.propertyTypeId || '',
        owners:
          existing.owners?.length > 0
            ? existing.owners.map((o) => ({
                partyId: o.partyId?._id,
                updateParty: true,
                name: o.partyId?.name || '',
                mobile: o.partyId?.mobile || '',
                email: o.partyId?.email || '',
                fullAddressText: o.partyId?.fullAddressText || '',
                ownershipShare: o.ownershipShare || '',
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
                propertyDetails: p.propertyDetails || '',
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
        landUseNotes: existing.landUseNotes || '',
        thirdPartyAgreements: existing.thirdPartyAgreements || { status: 'NOT_PROVIDED', entries: [] },
        courtCases: existing.courtCases || { status: 'NOT_PROVIDED', entries: [] },
        valuations: {
          ownerRate: { ...EMPTY_VALUATION, ...(existing.valuations?.ownerRate || {}), valuationDate: toDateInputValue(existing.valuations?.ownerRate?.valuationDate) },
          cardValue: { ...EMPTY_VALUATION, ...(existing.valuations?.cardValue || {}), valuationDate: toDateInputValue(existing.valuations?.cardValue?.valuationDate) },
          marketValue: { ...EMPTY_VALUATION, ...(existing.valuations?.marketValue || {}), valuationDate: toDateInputValue(existing.valuations?.marketValue?.valuationDate) },
        },
        otherIssuesStatus: existing.otherIssuesStatus || 'NOT_PROVIDED',
        otherIssues: existing.otherIssues || '',
        generalNotes: existing.generalNotes || '',
        landmark: existing.landmark || '',
        location: existing.location?.coordinates?.length === 2 ? existing.location : null,
        recordStatus: existing.recordStatus || 'ACTIVE',
        duplicateOverrideReason: existing.duplicateOverrideReason || '',
      });
    }
  }, [existing]);

  const saveMut = useMutation({
    mutationFn: async (payload) => {
      if (isEdit) {
        return propertiesApi.update(id, { ...payload, version });
      }
      return propertiesApi.create(payload);
    },
    onSuccess: async (saved) => {
      queryClient.invalidateQueries({ queryKey: ['properties'] });
      queryClient.invalidateQueries({ queryKey: ['property', id] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });

      if (!isEdit && returnProposalId) {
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

  const buildCleanPayload = (targetStatus, overrideReason = '') => ({
    ...form,
    propertyTypeId: form.propertyTypeId || null,
    landUseId: form.landUseId || null,
    reference: form.reference?.name?.trim() ? form.reference : null,
    owners: form.owners.filter((o) => o.name?.trim()),
    recordStatus: targetStatus,
    duplicateOverrideReason: overrideReason || form.duplicateOverrideReason,
  });

  const handleSave = async (targetStatus) => {
    if (targetStatus === 'ACTIVE' && !isEdit) {
      try {
        const candidates = await propertiesApi.duplicateCheck({
          parcels: form.parcels,
          owners: form.owners,
          location: form.location,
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
    saveMut.mutate(buildCleanPayload(targetStatus));
  };

  if (isEdit && loadingProp) return <LoadingSkeleton rows={10} />;

  const renderValuationBlock = (key, label, tooltip = '') => {
    const val = form.valuations[key] || EMPTY_VALUATION;
    const setVal = (patch) =>
      setForm((f) => ({
        ...f,
        valuations: { ...f.valuations, [key]: { ...val, ...patch } },
      }));

    return (
      <div className="p-4 rounded-xl border border-line bg-surface-secondary space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="md:col-span-2">
            <CurrencyInput
              label={label}
              value={val.amount}
              onChange={(amount) => setVal({ amount })}
              tooltip={tooltip}
            />
          </div>
          <Select
            label="Valuation Basis"
            value={val.basis || 'NOT_CONFIRMED'}
            onChange={(e) => setVal({ basis: e.target.value })}
            options={VALUATION_BASIS_OPTIONS}
          />
          <Select
            label="Unit (If Rate per Unit)"
            disabled={val.basis !== 'RATE_PER_UNIT'}
            value={val.unit || ''}
            placeholder="Select unit"
            onChange={(e) => setVal({ unit: e.target.value })}
            options={EXTENT_UNIT_OPTIONS}
          />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <Input
            label="Valuation Date (If Supplied)"
            type="date"
            value={val.valuationDate || ''}
            onChange={(e) => setVal({ valuationDate: e.target.value })}
          />
          <Input
            label="Source / Remarks"
            value={val.sourceRemarks || ''}
            onChange={(e) => setVal({ sourceRemarks: e.target.value })}
            placeholder="Source of figure or remarks"
          />
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={isEdit ? `Edit Property ${existing?.propertyNumber || ''}` : 'Register Property'}
        subtitle="Preserves all fields from the RPRG Property Detail form. Save as Draft anytime."
        breadcrumbs={[
          { label: 'Properties', to: '/properties' },
          { label: isEdit ? existing?.propertyNumber || 'Edit' : 'Register Property' },
        ]}
        actions={
          <>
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

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Persistent Section Navigation */}
        <aside className="lg:sticky lg:top-20 bg-surface border border-line rounded-xl p-3 space-y-1">
          <p className="px-2.5 py-1 text-[11px] font-semibold text-ink-muted uppercase">
            Form Sections
          </p>
          {SECTIONS.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              onClick={() => setActiveSection(s.id)}
              className={`block px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                activeSection === s.id
                  ? 'bg-accent/10 text-accent'
                  : 'text-ink-secondary hover:text-ink-primary hover:bg-surface-secondary'
              }`}
            >
              {s.label}
            </a>
          ))}
        </aside>

        {/* Form Body */}
        <div className="lg:col-span-3 space-y-6">
          {/* Section A */}
          <section id="sec-a" className="bg-surface border border-line rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-semibold text-ink-primary">
              Section A — Basic Property Record Information
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Input
                label="Property Reference Number"
                disabled
                value={isEdit ? existing?.propertyNumber : 'Auto-generated (RPRG/PD/YYYY/NNNN)'}
              />
              <Input
                label="Date"
                type="date"
                value={form.propertyDate}
                onChange={(e) => setForm((f) => ({ ...f, propertyDate: e.target.value }))}
              />
              <Select
                label="Property Type (Additional Configurable Field)"
                placeholder="Select Property Type"
                value={form.propertyTypeId}
                onChange={(e) => setForm((f) => ({ ...f, propertyTypeId: e.target.value }))}
                options={propTypes.map((p) => ({ value: p._id, label: p.label }))}
              />
            </div>
            <Input
              label="Property Details / Descriptive Name"
              required
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="e.g. Agricultural Land at Mokila Village / Commercial Plot at Madhapur"
            />
          </section>

          {/* Section B */}
          <section id="sec-b" className="bg-surface border border-line rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-semibold text-ink-primary">Section B — Owner Details</h2>
            <OwnerFields
              owners={form.owners}
              onChange={(owners) => setForm((f) => ({ ...f, owners }))}
            />
          </section>

          {/* Section C */}
          <section id="sec-c" className="bg-surface border border-line rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-ink-primary">Section C — Reference Details</h2>
              <p className="text-xs text-ink-secondary">
                Person who introduced or referred the property information (distinct from property owner).
              </p>
            </div>
            <PartyFields
              value={form.reference}
              onChange={(reference) => setForm((f) => ({ ...f, reference }))}
            />
          </section>

          {/* Section D */}
          <section id="sec-d" className="bg-surface border border-line rounded-xl p-6 space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-ink-primary">
                Section D — Land and Survey Details
              </h2>
              <p className="text-xs text-ink-secondary">
                Preserves subdivisions such as 125/2A exactly as entered. State is required for hierarchical dropdowns.
              </p>
            </div>
            <SurveyParcelTable
              parcels={form.parcels}
              onChange={(parcels) => setForm((f) => ({ ...f, parcels }))}
            />
          </section>

          {/* Section E */}
          <section id="sec-e" className="bg-surface border border-line rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-semibold text-ink-primary">
              Section E — Title and Transaction Details
            </h2>
            <Textarea
              label="Title (Supplied Ownership / Title Information)"
              rows={3}
              value={form.titleDetails}
              onChange={(e) => setForm((f) => ({ ...f, titleDetails: e.target.value }))}
              placeholder="Record title deeds, link documents, or pattadar passbook details supplied..."
              hint="Recorded information only — does not certify legal ownership."
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Select
                label="Sale / Dev. / Others"
                placeholder="Select transaction type"
                value={form.transactionType}
                onChange={(e) => setForm((f) => ({ ...f, transactionType: e.target.value }))}
                options={TRANSACTION_TYPE_OPTIONS}
              />
              <Select
                label="Nature of Land use / zone"
                placeholder="Select land use / zone"
                value={form.landUseId}
                onChange={(e) => setForm((f) => ({ ...f, landUseId: e.target.value }))}
                options={landUses.map((l) => ({ value: l._id, label: l.label }))}
              />
            </div>
            {form.transactionType === 'OTHERS' && (
              <Input
                label="Transaction Type (Others — Specify)"
                value={form.transactionOtherDetails}
                onChange={(e) => setForm((f) => ({ ...f, transactionOtherDetails: e.target.value }))}
              />
            )}
            <Input
              label="Land Use / Zoning Notes"
              value={form.landUseNotes}
              onChange={(e) => setForm((f) => ({ ...f, landUseNotes: e.target.value }))}
            />
          </section>

          {/* Section F */}
          <section id="sec-f" className="bg-surface border border-line rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-semibold text-ink-primary">
              Section F — Any Third Party Agreements
            </h2>
            <DocumentStatusSelector
              label="Any Third Party Agreements"
              value={form.thirdPartyAgreements.status}
              onChange={(status) =>
                setForm((f) => ({
                  ...f,
                  thirdPartyAgreements: { ...f.thirdPartyAgreements, status },
                }))
              }
            />
            {form.thirdPartyAgreements.entries.map((entry, idx) => (
              <div key={idx} className="p-4 rounded-xl border border-line bg-surface-secondary space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-semibold text-ink-secondary">Agreement #{idx + 1}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        thirdPartyAgreements: {
                          ...f.thirdPartyAgreements,
                          entries: f.thirdPartyAgreements.entries.filter((_, i) => i !== idx),
                        },
                      }))
                    }
                  >
                    <Trash2 className="w-3.5 h-3.5 text-danger" />
                  </Button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <Input
                    label="Other Party Name"
                    value={entry.otherPartyName || ''}
                    onChange={(e) => {
                      const next = [...form.thirdPartyAgreements.entries];
                      next[idx] = { ...entry, otherPartyName: e.target.value };
                      setForm((f) => ({ ...f, thirdPartyAgreements: { ...f.thirdPartyAgreements, entries: next } }));
                    }}
                  />
                  <Input
                    label="Reference Number"
                    value={entry.referenceNumber || ''}
                    onChange={(e) => {
                      const next = [...form.thirdPartyAgreements.entries];
                      next[idx] = { ...entry, referenceNumber: e.target.value };
                      setForm((f) => ({ ...f, thirdPartyAgreements: { ...f.thirdPartyAgreements, entries: next } }));
                    }}
                  />
                  <Input
                    label="Agreement Date"
                    type="date"
                    value={toDateInputValue(entry.agreementDate)}
                    onChange={(e) => {
                      const next = [...form.thirdPartyAgreements.entries];
                      next[idx] = { ...entry, agreementDate: e.target.value };
                      setForm((f) => ({ ...f, thirdPartyAgreements: { ...f.thirdPartyAgreements, entries: next } }));
                    }}
                  />
                </div>
                <Input
                  label="Agreement Description & Remarks"
                  value={entry.agreementDescription || ''}
                  onChange={(e) => {
                    const next = [...form.thirdPartyAgreements.entries];
                    next[idx] = { ...entry, agreementDescription: e.target.value };
                    setForm((f) => ({ ...f, thirdPartyAgreements: { ...f.thirdPartyAgreements, entries: next } }));
                  }}
                />
              </div>
            ))}
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                setForm((f) => ({
                  ...f,
                  thirdPartyAgreements: {
                    ...f.thirdPartyAgreements,
                    entries: [
                      ...f.thirdPartyAgreements.entries,
                      { otherPartyName: '', referenceNumber: '', agreementDate: '', agreementDescription: '', remarks: '' },
                    ],
                  },
                }))
              }
            >
              <Plus className="w-4 h-4" />
              Add Third-Party Agreement Entry
            </Button>
          </section>

          {/* Section G */}
          <section id="sec-g" className="bg-surface border border-line rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-semibold text-ink-primary">Section G — Court Cases</h2>
            <DocumentStatusSelector
              label="Court Cases"
              value={form.courtCases.status}
              onChange={(status) =>
                setForm((f) => ({
                  ...f,
                  courtCases: { ...f.courtCases, status },
                }))
              }
            />
            {form.courtCases.entries.map((entry, idx) => (
              <div key={idx} className="p-4 rounded-xl border border-line bg-surface-secondary space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-semibold text-ink-secondary">Court Case #{idx + 1}</span>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        courtCases: {
                          ...f.courtCases,
                          entries: f.courtCases.entries.filter((_, i) => i !== idx),
                        },
                      }))
                    }
                  >
                    <Trash2 className="w-3.5 h-3.5 text-danger" />
                  </Button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <Input
                    label="Case Number"
                    value={entry.caseNumber || ''}
                    onChange={(e) => {
                      const next = [...form.courtCases.entries];
                      next[idx] = { ...entry, caseNumber: e.target.value };
                      setForm((f) => ({ ...f, courtCases: { ...f.courtCases, entries: next } }));
                    }}
                  />
                  <Input
                    label="Court Name"
                    value={entry.courtName || ''}
                    onChange={(e) => {
                      const next = [...form.courtCases.entries];
                      next[idx] = { ...entry, courtName: e.target.value };
                      setForm((f) => ({ ...f, courtCases: { ...f.courtCases, entries: next } }));
                    }}
                  />
                  <Input
                    label="Recorded Case Status"
                    value={entry.recordedCaseStatus || ''}
                    onChange={(e) => {
                      const next = [...form.courtCases.entries];
                      next[idx] = { ...entry, recordedCaseStatus: e.target.value };
                      setForm((f) => ({ ...f, courtCases: { ...f.courtCases, entries: next } }));
                    }}
                  />
                </div>
                <Input
                  label="Case Description & Remarks"
                  value={entry.caseDescription || ''}
                  onChange={(e) => {
                    const next = [...form.courtCases.entries];
                    next[idx] = { ...entry, caseDescription: e.target.value };
                    setForm((f) => ({ ...f, courtCases: { ...f.courtCases, entries: next } }));
                  }}
                />
              </div>
            ))}
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                setForm((f) => ({
                  ...f,
                  courtCases: {
                    ...f.courtCases,
                    entries: [
                      ...f.courtCases.entries,
                      { caseNumber: '', courtName: '', recordedCaseStatus: '', caseDescription: '', remarks: '' },
                    ],
                  },
                }))
              }
            >
              <Plus className="w-4 h-4" />
              Add Court Case Entry
            </Button>
          </section>

          {/* Section H */}
          <section id="sec-h" className="bg-surface border border-line rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-semibold text-ink-primary">Section H — Property Valuation</h2>
            <p className="text-xs text-ink-secondary">
              Manually recorded values only. Unknown values remain blank and are never converted to ₹0.
            </p>
            {renderValuationBlock('ownerRate', 'Owner Rate')}
            {renderValuationBlock(
              'cardValue',
              'Card Value',
              'Card Value is a client-defined property value. Confirm the intended basis before recording this amount.'
            )}
            {renderValuationBlock('marketValue', 'Market Value')}
          </section>

          {/* Section I */}
          <section id="sec-i" className="bg-surface border border-line rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-semibold text-ink-primary">
              Section I — Other Issues and General Notes
            </h2>
            <DocumentStatusSelector
              label="Any Other Issues (Status)"
              value={form.otherIssuesStatus}
              onChange={(otherIssuesStatus) => setForm((f) => ({ ...f, otherIssuesStatus }))}
            />
            <Textarea
              label="Any Other Issues (Details)"
              rows={3}
              value={form.otherIssues}
              onChange={(e) => setForm((f) => ({ ...f, otherIssues: e.target.value }))}
            />
            <Textarea
              label="General Notes"
              rows={5}
              value={form.generalNotes}
              onChange={(e) => setForm((f) => ({ ...f, generalNotes: e.target.value }))}
              placeholder="Substantial notes regarding property inspection, access road, boundaries, etc."
            />
          </section>

          {/* Section J */}
          <section id="sec-j" className="bg-surface border border-line rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-semibold text-ink-primary">
              Section J — Land Mark Of Property
            </h2>
            <Input
              label="Land Mark Of Property"
              value={form.landmark}
              onChange={(e) => setForm((f) => ({ ...f, landmark: e.target.value }))}
              placeholder="Nearby identifiable landmarks, approach roads, or junctions"
            />
          </section>

          {/* Section K */}
          <section id="sec-k" className="bg-surface border border-line rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-semibold text-ink-primary">Section K — Map and Location</h2>
            <MapPicker
              latitude={form.location?.coordinates?.[1] ?? null}
              longitude={form.location?.coordinates?.[0] ?? null}
              landmark={form.landmark}
              onChange={({ latitude, longitude }) =>
                setForm((f) => ({
                  ...f,
                  location: { type: 'Point', coordinates: [longitude, latitude] },
                }))
              }
            />
          </section>

          {/* Section M — Review */}
          <section id="sec-m" className="bg-surface border border-line rounded-xl p-6 space-y-4">
            <h2 className="text-lg font-semibold text-ink-primary flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-success" />
              Section M — Final Review &amp; Submit
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm bg-surface-secondary p-4 rounded-xl border border-line">
              <div>
                <span className="text-ink-muted text-xs block">Description</span>
                <span className="font-medium">{form.description || 'Not provided'}</span>
              </div>
              <div>
                <span className="text-ink-muted text-xs block">Owners</span>
                <span className="font-medium">
                  {form.owners.map((o) => o.name).filter(Boolean).join(', ') || 'None'}
                </span>
              </div>
              <div>
                <span className="text-ink-muted text-xs block">Survey Numbers</span>
                <span className="font-medium">
                  {form.parcels.map((p) => p.surveyNumber).filter(Boolean).join(', ') || 'None'}
                </span>
              </div>
              <div>
                <span className="text-ink-muted text-xs block">Valuations (Owner / Card / Market)</span>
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
          saveMut.mutate(buildCleanPayload('ACTIVE', reason));
        }}
      />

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
                await queryClient.invalidateQueries({ queryKey: ['property', id] });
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

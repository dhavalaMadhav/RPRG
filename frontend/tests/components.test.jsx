import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, renderHook, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CurrencyInput } from '../src/components/ui/CurrencyInput.jsx';
import { StatusBadge } from '../src/components/ui/StatusBadge.jsx';
import { ITRMatrix } from '../src/components/forms/ITRMatrix.jsx';
import { KYCMatrix } from '../src/components/forms/KYCMatrix.jsx';
import { FormStepper } from '../src/components/shared/FormStepper.jsx';
import { DraftStatusIndicator } from '../src/components/shared/DraftStatusIndicator.jsx';
import { BrandLogo } from '../src/components/shared/BrandLogo.jsx';
import { LandingPage } from '../src/features/landing/LandingPage.jsx';
import { ToastProvider } from '../src/context/ToastContext.jsx';
import { extractPanFromText, validatePanImageFile } from '../src/utils/panOcr.js';
import { validateGstin, validateIndianMobile, validatePan } from '../src/utils/indianValidators.js';
import {
  buildFormProgressKey,
  loadFormProgress,
  saveFormProgress,
  clearFormProgress,
} from '../src/utils/formProgress.js';
import { useFormDraftProgress } from '../src/hooks/useFormDraftProgress.js';
import { classifyApiError, resolveApiBaseUrl } from '../src/services/apiClient.js';
import { buildLiveWsUrl } from '../src/services/voice.api.js';
import { VoiceNotesPanel } from '../src/features/voice/VoiceNotesPanel.jsx';
import { VoicePlayerBar } from '../src/features/voice/VoicePlayerBar.jsx';

describe('Frontend Component Tests', () => {
  it('CurrencyInput formats Indian INR preview and never defaults empty to 0', () => {
    const onChange = vi.fn();
    render(<CurrencyInput label="Market Value" value="10000000" onChange={onChange} />);
    expect(screen.getByText('₹1,00,00,000')).toBeInTheDocument();

    render(<CurrencyInput label="Empty Value" value="" onChange={onChange} />);
    expect(screen.queryByText('₹0')).not.toBeInTheDocument();
  });

  it('StatusBadge renders four-state information statuses accurately', () => {
    render(
      <div>
        <StatusBadge status="YES" />
        <StatusBadge status="NO" />
        <StatusBadge status="NOT_PROVIDED" />
        <StatusBadge status="PENDING" />
      </div>
    );
    expect(screen.getByText('Yes')).toBeInTheDocument();
    expect(screen.getByText('No')).toBeInTheDocument();
    expect(screen.getByText('Not provided')).toBeInTheDocument();
    expect(screen.getByText('Pending')).toBeInTheDocument();
  });

  it('ITRMatrix renders 2026-27, 2025-26, 2024-25 and supports adding dynamic years', () => {
    const onChange = vi.fn();
    const records = [
      { partyRole: 'APPLICANT', partyLabel: 'Applicant', yearLabel: '2026-27', yearClassification: 'NOT_CONFIRMED', status: 'PENDING', remarks: '' },
      { partyRole: 'APPLICANT', partyLabel: 'Applicant', yearLabel: '2025-26', yearClassification: 'NOT_CONFIRMED', status: 'YES', remarks: '' },
      { partyRole: 'APPLICANT', partyLabel: 'Applicant', yearLabel: '2024-25', yearClassification: 'NOT_CONFIRMED', status: 'NOT_PROVIDED', remarks: '' },
    ];
    render(<ITRMatrix records={records} onChange={onChange} />);
    expect(screen.getByText('2026-27')).toBeInTheDocument();
    expect(screen.getByText('2025-26')).toBeInTheDocument();
    expect(screen.getByText('2024-25')).toBeInTheDocument();

    const input = screen.getByPlaceholderText('e.g. 2023-24');
    fireEvent.change(input, { target: { value: '2023-24' } });
    fireEvent.click(screen.getByText('Add Year'));
    expect(onChange).toHaveBeenCalledWith(
      expect.arrayContaining([expect.objectContaining({ yearLabel: '2023-24' })])
    );
  });

  it('KYCMatrix validates PAN uppercase + category, enforces 4-digit Aadhaar, and offers local PAN Upload', () => {
    const onChange = vi.fn();
    render(
      <ToastProvider>
        <KYCMatrix
          records={[
            {
              partyRole: 'APPLICANT',
              partyLabel: 'Applicant',
              panStatus: 'YES',
              panNumber: 'abcpp1234f',
              aadhaarStatus: 'YES',
              aadhaarNumber: '9012',
            },
            { partyRole: 'FIRM_COMPANY', partyLabel: 'Firm / Company', panStatus: 'YES' },
          ]}
          onChange={onChange}
        />
      </ToastProvider>
    );
    expect(screen.getByText('Applicable to individuals only')).toBeInTheDocument();
    expect(screen.getByText(/Valid PAN format/)).toBeInTheDocument();
    expect(screen.getByText('Valid Aadhaar last 4 digits')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Upload/i })).toHaveLength(2);
  });

  it('extractPanFromText isolates only 10-character PAN and validates image magic bytes locally', async () => {
    const sampleOcr = 'INCOME TAX DEPARTMENT GOVT OF INDIA\nRAJESH KUMAR SHARMA\n01/05/1988\nABCPP1234F\nSignature';
    expect(extractPanFromText(sampleOcr)).toBe('ABCPP1234F');
    expect(extractPanFromText('UNREADABLE BLURRED TEXT')).toBe('');

    const badFile = new File(['hello'], 'fake.png', { type: 'image/png' });
    const badRes = await validatePanImageFile(badFile);
    expect(badRes.valid).toBe(false);

    const pngHeader = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const validPng = new File([pngHeader], 'pan.png', { type: 'image/png' });
    const pngRes = await validatePanImageFile(validPng);
    expect(pngRes.valid).toBe(true);

    expect(validatePan('abcde1234f', 'APPLICANT').normalized).toBe('ABCDE1234F');
    expect(validateGstin('36AABCT9999K1ZC', { businessPan: 'AABCC1234F' }).panMismatch).toBe(true);
    expect(validateIndianMobile('+91 98480 12345').normalized).toBe('9848012345');
  });

  it('FormStepper renders 8 Loan Proposal steps with counter and genuine completion indicators', () => {
    const steps = [
      { key: '1', label: 'Borrower & Reference', title: 'Borrower & Reference Details', completed: true },
      { key: '2', label: 'KYC Documents', title: 'KYC Documents', completed: false },
      { key: '3', label: 'Income Tax Returns', title: 'Income Tax Returns', completed: false },
      { key: '4', label: 'Nature of Loan, GST & Notes', title: 'Nature of Loan, GST & Notes', completed: false },
      { key: '5', label: 'Loan Details Table', title: 'Loan Details Table', completed: false },
      { key: '6', label: 'Property & Loan Required', title: 'Property & Loan Required', completed: false },
      { key: '7', label: 'Promoter / Borrower', title: 'Promoter / Borrower', completed: false },
      { key: '8', label: 'Nature of Loan Narrative', title: 'Nature of Loan Narrative', completed: false },
    ];
    const onSelect = vi.fn();
    render(<FormStepper eyebrow="LOAN PROPOSAL" steps={steps} currentStep={1} onStepSelect={onSelect} />);
    expect(screen.getByText('Step 2 of 8')).toBeInTheDocument();
    expect(screen.getByText('KYC Documents', { selector: 'h2' })).toBeInTheDocument();
  });

  it('formProgress isolates non-sensitive navigation state per user, formType, and scope', () => {
    window.localStorage.clear();
    const draftObjId = '507f1f77bcf86cd799439011';
    saveFormProgress('userA', 'proposal', 'new', {
      draftId: draftObjId,
      currentStep: 2,
      completedSteps: [true, true, false],
      panNumber: 'ABCPP1234F',
      aadhaarNumber: '9012',
    });

    const rawStored = window.localStorage.getItem(buildFormProgressKey('userA', 'proposal', 'new'));
    expect(rawStored).not.toContain('ABCPP1234F');
    expect(rawStored).not.toContain('9012');

    expect(loadFormProgress('userA', 'proposal', 'new')).toMatchObject({
      draftId: draftObjId,
      currentStep: 2,
      completedSteps: [true, true, false],
    });
    expect(loadFormProgress('userB', 'proposal', 'new')).toBeNull();
    expect(loadFormProgress('userA', 'property', 'new')).toBeNull();

    clearFormProgress('userA', 'proposal', 'new');
    expect(loadFormProgress('userA', 'proposal', 'new')).toBeNull();
  });

  it('useFormDraftProgress auto-saves drafts, flushes on step change, restores state, and protects ACTIVE records', async () => {
    window.localStorage.clear();
    const draftId = '507f1f77bcf86cd799439012';
    const saveDraftApi = vi.fn().mockResolvedValue({ id: draftId, version: 2, recordStatus: 'DRAFT' });
    const discardDraftApi = vi.fn().mockResolvedValue({ discarded: true });

    const { result, unmount } = renderHook(() =>
      useFormDraftProgress({
        userId: 'user-1',
        formType: 'proposal',
        routeRecordId: null,
        recordScope: 'new',
        totalSteps: 8,
        serializeDraft: () => ({ borrower: { name: 'Venkat' } }),
        saveDraftApi,
        discardDraftApi,
      })
    );

    await act(async () => {
      result.current.markDirty([true, false]);
      await result.current.goToStep(1);
    });

    expect(saveDraftApi).toHaveBeenCalledTimes(1);
    expect(result.current.saveState).toBe('saved');
    expect(result.current.step).toBe(1);
    expect(result.current.activeDraftId).toBe(draftId);

    // Re-mount simulates full browser refresh -> restores step 1 and draftId
    unmount();
    const remounted = renderHook(() =>
      useFormDraftProgress({
        userId: 'user-1',
        formType: 'proposal',
        routeRecordId: null,
        recordScope: 'new',
        totalSteps: 8,
        serializeDraft: () => ({}),
        saveDraftApi,
        discardDraftApi,
      })
    );
    expect(remounted.result.current.step).toBe(1);
    expect(remounted.result.current.restoredDraftId).toBe(draftId);

    // Discard draft calls backend and clears localStorage progress
    await act(async () => {
      await remounted.result.current.discardDraft();
    });
    expect(discardDraftApi).toHaveBeenCalledWith(draftId);
    expect(loadFormProgress('user-1', 'proposal', 'new')).toBeNull();

    // Submitted ACTIVE record edit must never trigger backend auto-save
    const activeSaveSpy = vi.fn();
    const activeHook = renderHook(() =>
      useFormDraftProgress({
        userId: 'user-1',
        formType: 'proposal',
        routeRecordId: '507f1f77bcf86cd799439099',
        recordScope: '507f1f77bcf86cd799439099',
        totalSteps: 8,
        loadedRecordStatus: 'ACTIVE',
        serializeDraft: () => ({}),
        saveDraftApi: activeSaveSpy,
      })
    );
    await act(async () => {
      activeHook.result.current.markDirty([true]);
      await activeHook.result.current.goToStep(2);
    });
    expect(activeSaveSpy).not.toHaveBeenCalled();

    render(<DraftStatusIndicator saveState="saving" />);
    expect(screen.getByText('Saving...')).toBeInTheDocument();
  });

  it('resolveApiBaseUrl validates production configuration explicitly and classifies API errors', () => {
    expect(resolveApiBaseUrl('/api/v1 ', { isProd: true })).toBe('/api/v1');
    expect(resolveApiBaseUrl('https://rprg.onrender.com/api/v1 ', { isProd: true })).toBe(
      'https://rprg.onrender.com/api/v1'
    );
    expect(() => resolveApiBaseUrl('', { isProd: true })).toThrow(/required/i);
    expect(() => resolveApiBaseUrl('http://localhost:5000', { isProd: true })).toThrow(/local host/i);

    expect(
      classifyApiError({ response: { status: 401, data: { error: { message: 'Authentication required.' } } } }).category
    ).toBe('AUTH_ERROR');
    expect(classifyApiError({ response: { status: 503 } }).category).toBe('COLD_START_OR_UNAVAILABLE');
    expect(classifyApiError({ code: 'ECONNABORTED' }).category).toBe('TIMEOUT');
    expect(classifyApiError({ code: 'ERR_NETWORK', message: 'Network Error' }).category).toBe('NETWORK_ERROR');
  });

  it('LandingPage renders editorial headline, capabilities, and links Sign In / Access Portal to /login', () => {
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    );
    expect(screen.getByAltText(/RPRG Law Firm/i)).toBeInTheDocument();
    expect(screen.getByText('A unified')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Sign In/i })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: /Access Portal/i })).toHaveAttribute('href', '/login');
    expect(screen.getByText(/Loan Proposal/)).toBeInTheDocument();
    expect(screen.getByText(/Secure/)).toBeInTheDocument();
  });

  it('BrandLogo switches between black PNG in light mode and white PNG in dark mode', async () => {
    document.documentElement.classList.remove('dark');
    render(<BrandLogo />);
    const img = screen.getByAltText('RPRG Law Firm');
    expect(img.getAttribute('src')).toContain('rprg-logo-black');

    document.documentElement.classList.add('dark');
    await waitFor(() => {
      expect(img.getAttribute('src')).toContain('rprg-logo-white');
    });
    document.documentElement.classList.remove('dark');
  });

  it('BrandLogo icon layout switches between black and white no-text PNGs', async () => {
    document.documentElement.classList.remove('dark');
    render(<BrandLogo layout="icon" />);
    const img = screen.getByAltText('RPRG Law Firm');
    expect(img.getAttribute('src')).toContain('rprg-logo-no-text-black');

    document.documentElement.classList.add('dark');
    await waitFor(() => {
      expect(img.getAttribute('src')).toContain('rprg-logo-no-text-white');
    });
    document.documentElement.classList.remove('dark');
  });

  it('VoiceNotesPanel groups notes by legal category, distinguishes AI Draft/Approved/Manual, and adds notes', async () => {
    const onAddNote = vi.fn().mockResolvedValue();
    const onUpdateNote = vi.fn().mockResolvedValue();
    const onNarrateNotes = vi.fn();

    render(
      <VoiceNotesPanel
        notes={[
          {
            id: 'n1',
            category: 'Key observations',
            content: 'Survey No. 112/B matches parent sale deed.',
            sourceType: 'AI_DOCUMENT',
            isAiDraft: true,
            isApproved: false,
            documentName: 'TitleDeed.pdf',
            pageNumber: 2,
          },
          {
            id: 'n2',
            category: 'Risks and concerns',
            content: 'Latest tax receipt is pending verification.',
            sourceType: 'MANUAL',
            isAiDraft: false,
            isApproved: true,
          },
        ]}
        onAddNote={onAddNote}
        onUpdateNote={onUpdateNote}
        onDeleteNote={vi.fn()}
        onRegenerateNotes={vi.fn()}
        onDownloadPdf={vi.fn()}
        onNarrateNotes={onNarrateNotes}
      />
    );

    expect(screen.getByText('Key observations')).toBeInTheDocument();
    expect(screen.getByText('AI Draft')).toBeInTheDocument();
    expect(screen.getByText('TitleDeed.pdf · p.2')).toBeInTheDocument();
    expect(screen.getByText('Manual')).toBeInTheDocument();
    expect(screen.getByText(/1 AI draft note pending authorized review/i)).toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Approve AI note'));
    expect(onUpdateNote).toHaveBeenCalledWith('n1', { isApproved: true });

    fireEvent.click(screen.getByRole('button', { name: /Read Notes/i }));
    expect(onNarrateNotes).toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: /^Add$/i }));
    fireEvent.change(screen.getByPlaceholderText(/Enter verified legal observation/i), {
      target: { value: 'Verify EC for 30 years.' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save Manual Note/i }));
    await waitFor(() => {
      expect(onAddNote).toHaveBeenCalledWith({
        category: 'Key observations',
        content: 'Verify EC for 30 years.',
      });
    });
  });

  it('VoicePlayerBar displays source badge, speed options, Play Full Session, and builds WS URL cleanly', () => {
    const onPlayFullSession = vi.fn();
    render(
      <VoicePlayerBar
        playlist={[
          {
            id: 'p1',
            title: 'TitleDeed.pdf — Page 1',
            sourceBadge: 'Doc Reading',
            audioUrl: '',
            isGenerated: true,
          },
        ]}
        activeIndex={0}
        playbackSpeed={1}
        onSelectIndex={vi.fn()}
        onPlaybackSpeedChange={vi.fn()}
        onPlayFullSession={onPlayFullSession}
      />
    );
    expect(screen.getByText('TitleDeed.pdf — Page 1')).toBeInTheDocument();
    expect(screen.getByText('Doc Reading')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Play Full Session/i }));
    expect(onPlayFullSession).toHaveBeenCalled();

    const wsUrl = buildLiveWsUrl({ ticket: 'abc.def', sessionId: 's1', language: 'te-IN' });
    expect(wsUrl).toContain('/api/v1/voice/live');
    expect(wsUrl).toContain('ticket=abc.def');
    expect(wsUrl).toContain('language=te-IN');
  });
});

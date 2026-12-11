import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CurrencyInput } from '../src/components/ui/CurrencyInput.jsx';
import { StatusBadge } from '../src/components/ui/StatusBadge.jsx';
import { ITRMatrix } from '../src/components/forms/ITRMatrix.jsx';
import { KYCMatrix } from '../src/components/forms/KYCMatrix.jsx';
import { BrandLogo } from '../src/components/shared/BrandLogo.jsx';
import { LandingPage } from '../src/features/landing/LandingPage.jsx';
import { ToastProvider } from '../src/context/ToastContext.jsx';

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

  it('KYCMatrix prevents Firm/Company Aadhaar entry', () => {
    render(
      <ToastProvider>
        <KYCMatrix
          records={[
            { partyRole: 'APPLICANT', partyLabel: 'Applicant', panStatus: 'YES', aadhaarStatus: 'YES' },
            { partyRole: 'FIRM_COMPANY', partyLabel: 'Firm / Company', panStatus: 'YES' },
          ]}
          onChange={() => {}}
        />
      </ToastProvider>
    );
    expect(screen.getByText('Applicable to individuals only')).toBeInTheDocument();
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
});

import { test, expect } from '@playwright/test';
import { authenticator } from 'otplib';

// End-to-End Browser Verification Test (requires running backend API + frontend Vite server + test MongoDB)
test.describe('RPRG Portal UI & Full Navigation Acceptance', () => {
  test('Login -> MFA -> Dashboard -> Properties -> Proposals -> Search -> Reports -> Admin -> Settings', async ({
    page,
  }) => {
    const email = process.env.E2E_ADMIN_EMAIL || 'e2e-admin@rprg-test.local';
    const password = process.env.E2E_ADMIN_PASSWORD || 'TestAdmin@2026!';
    const mfaSecret = process.env.E2E_MFA_SECRET || '';

    await page.goto('/login');
    await expect(page.getByText('Secure Employee Access')).toBeVisible();

    await page.getByLabel('Email Address').fill(email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: /Continue to MFA/i }).click();

    await page.waitForURL('**/mfa');

    if (mfaSecret) {
      const code = authenticator.generate(mfaSecret);
      await page.getByLabel(/6-Digit Authenticator Code/i).fill(code);
      await page.getByRole('button', { name: /Verify/i }).click();
      await page.waitForURL('**/dashboard');

      // Visit primary routes
      for (const route of [
        '/dashboard',
        '/properties',
        '/properties/new',
        '/proposals',
        '/proposals/new',
        '/search',
        '/reports',
        '/master-data',
        '/users',
        '/audit-logs',
        '/archived',
        '/settings/profile',
        '/settings/appearance',
        '/help',
      ]) {
        await page.goto(route);
        await expect(page.locator('h1')).toBeVisible();
      }
    }
  });
});

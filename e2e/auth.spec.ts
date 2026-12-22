import { expect, test } from '@playwright/test';

import { TRAVELER } from './support/accounts';
import { signIn } from './support/helpers';

test.describe('authentication and route protection', () => {
  test('sends unauthenticated visitors from / to the login page', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'Your vacation is almost here.',
    );
    await expect(page).toHaveTitle('Sign in · Sky to Stay');
  });

  test('denies direct access to the flight form and remembers the destination', async ({
    page,
  }) => {
    await page.goto('/flight-details');
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fflight-details$/);
    await expect(page.getByLabel('Flight number')).toHaveCount(0);
  });

  test('grants access with valid email and password', async ({ page }) => {
    await signIn(page);
    await expect(page.getByTestId('greeting')).toHaveText('Welcome aboard, Jordan');
    await expect(page.getByTestId('user-indicator')).toContainText(TRAVELER.displayName);
    await expect(page.getByRole('navigation', { name: 'Progress' })).toBeVisible();
  });

  test('shows a clear error for invalid credentials', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email address').fill(TRAVELER.email);
    await page.getByLabel('Password', { exact: true }).fill('not-the-password');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();

    await expect(page.getByTestId('auth-error')).toContainText(
      'That email and password combination didn’t work',
    );
    await expect(page).toHaveURL(/\/login$/);
  });

  test('restores the session after a page refresh', async ({ page }) => {
    await signIn(page);
    await page.reload();
    await expect(page).toHaveURL(/\/flight-details$/);
    await expect(page.getByTestId('greeting')).toHaveText('Welcome aboard, Jordan');
  });

  test('keeps signed-in travelers away from the login page', async ({ page }) => {
    await signIn(page);
    await page.goto('/login');
    await expect(page).toHaveURL(/\/flight-details$/);
  });

  test('sign-out ends access to protected pages', async ({ page }) => {
    await signIn(page);
    await page.getByRole('button', { name: 'Sign out' }).click();
    await expect(page).toHaveURL(/\/login$/);

    await page.goto('/flight-details');
    await expect(page).toHaveURL(/\/login\?returnUrl=/);
    await page.reload();
    await expect(page).toHaveURL(/\/login\?returnUrl=/);
  });

  test('signing out in another tab discards an unfinished form without a prompt', async ({
    page,
    context,
  }) => {
    await signIn(page);
    const other = await context.newPage();
    await other.goto('/flight-details');
    await expect(other.getByLabel('Flight number')).toBeVisible();
    await page.getByLabel('Flight number').fill('DL1234');
    const prompts: string[] = [];
    page.on('dialog', async (dialog) => {
      prompts.push(dialog.message());
      await dialog.dismiss();
    });
    await other.getByRole('button', { name: 'Sign out' }).click();
    await expect(other).toHaveURL(/\/login$/);
    await page.bringToFront();
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByLabel('Flight number')).toHaveCount(0);
    expect(prompts).toEqual([]);
    await page.goBack();
    await expect(page.getByLabel('Flight number')).toHaveCount(0);
  });

  test('handles direct visits to the confirmation page', async ({ page }) => {
    await page.goto('/confirmation');
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fconfirmation$/);

    await signIn(page);
    await page.goto('/confirmation');
    await expect(page).toHaveURL(/\/flight-details$/);
  });

  test('offers password reset without revealing whether an account exists', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Forgot password?' }).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText('Reset your password');
    await page.getByLabel('Email address').fill('nobody-here@example.com');
    await page.getByRole('button', { name: 'Send reset link' }).click();
    await expect(page.getByRole('status')).toContainText(
      'If an account exists for nobody-here@example.com',
    );
  });

  test('shows a friendly 404 page for unknown routes', async ({ page }) => {
    await page.goto('/this-page-does-not-exist');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(
      'This page missed its connection',
    );
    await page.getByRole('link', { name: 'Back to Sky to Stay' }).click();
    await expect(page).toHaveURL(/\/login$/);
  });
});

test.describe('API proxy security', () => {
  test('rejects submissions without a Firebase ID token', async ({ request }) => {
    const response = await request.post('/api/flight-info', {
      data: {
        airline: 'Delta Air Lines',
        arrivalDate: '2030-01-01',
        arrivalTime: '10:00',
        flightNumber: 'DL1',
        numOfGuests: 1,
      },
    });
    expect(response.status()).toBe(401);
    expect(await response.json()).toEqual({
      error: { code: 'UNAUTHENTICATED', message: expect.any(String) },
    });
  });

  test('rejects forged tokens', async ({ request }) => {
    const response = await request.post('/api/flight-info', {
      headers: { Authorization: 'Bearer eyJhbGciOiJub25lIn0.eyJ1aWQiOiJhZG1pbiJ9.' },
      data: {},
    });
    expect(response.status()).toBe(401);
  });
});

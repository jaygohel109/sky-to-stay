import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { AUTH_EMULATOR, EMULATOR_PROJECT } from './support/accounts';
import { fillFlightForm, reviewAndSubmit, isoDateFromToday } from './support/helpers';

const identity = AUTH_EMULATOR + '/identitytoolkit.googleapis.com/v1/accounts:';

async function emailCode(email: string, type: string) {
  const res = await fetch(
    AUTH_EMULATOR + '/emulator/v1/projects/' + EMULATOR_PROJECT + '/oobCodes',
  );
  const { oobCodes } = await res.json();
  return oobCodes.findLast(
    (code: { email: string; requestType: string }) =>
      code.email === email && code.requestType === type,
  )?.oobCode;
}

test('new accounts must verify before access and can reset a password', async ({
  page,
  request,
}) => {
  test.setTimeout(60000);
  const email = 'signup-' + Date.now() + '@example.com';
  const password = 'Temporary-Test-123!';
  const invite = () => {
    const link = execFileSync(
      process.execPath,
      ['scripts/create-invitation.mjs', '--local', '--email', email],
      { encoding: 'utf8' },
    )
      .trim()
      .split('\n')
      .at(-1)!;
    return new URL(link).hash.slice(1);
  };
  const token = invite();
  await page.goto('/invite#' + token);
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel('Email address')).toHaveValue(email);
  await expect(page.getByLabel('Email address')).not.toBeEditable();
  const create = page.getByRole('button', { name: 'Create account', exact: true });
  await create.click();
  await page.getByLabel('Full name').fill('Test Guest');

  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password').fill('wrong');
  await create.click();
  await expect(page.getByText('Please repeat the same password.')).toBeVisible();
  await page.getByLabel('Confirm password').fill(password);
  await create.click();
  await expect(page.getByRole('heading', { name: 'Verify your email' })).toBeVisible();
  await page.goto('/flight-details');
  await expect(page).toHaveURL(/\/login\?/);
  const tokenResponse = await request.post(identity + 'signInWithPassword?key=demo-api-key', {
    data: { email, password, returnSecureToken: true },
  });
  const { idToken } = await tokenResponse.json();
  const denied = await request.post('/api/flight-info', {
    data: {},
    headers: { Authorization: 'Bearer ' + idToken },
  });
  expect(denied.status()).toBe(403);
  await page.getByRole('button', { name: 'Resend verification email' }).click();
  await expect(page.getByRole('status')).toContainText('Verification email requested');
  const code = await emailCode(email, 'VERIFY_EMAIL');
  expect(code).toBeTruthy();
  const verified = await request.post(identity + 'update?key=demo-api-key', {
    data: { oobCode: code },
  });
  expect(verified.ok()).toBeTruthy();
  await page.getByRole('button', { name: 'I verified my email' }).click();
  await expect(page).toHaveURL(/\/flight-details$/);
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await page.getByRole('button', { name: 'Forgot password?' }).click();
  await page.getByLabel('Email address').fill(email);
  await page.getByRole('button', { name: 'Send reset link' }).click();
  await expect(page.getByRole('status')).toContainText(email);
  const newPassword = 'Changed-Test-123!';
  const reset = await request.post(identity + 'resetPassword?key=demo-api-key', {
    data: { oobCode: await emailCode(email, 'PASSWORD_RESET'), newPassword },
  });
  expect(reset.ok()).toBeTruthy();
  const login = await request.post(identity + 'signInWithPassword?key=demo-api-key', {
    data: { email, password: newPassword, returnSecureToken: true },
  });
  const session = await login.json();
  expect(session.idToken).toBeTruthy();
  const auth = { Authorization: 'Bearer ' + session.idToken };
  const body = {
    airline: 'Test Air',
    flightNumber: 'ZZ9123',
    arrivalDate: isoDateFromToday(7),
    arrivalTime: '10:27',
    numOfGuests: 2,
  };
  const direct = await request.post('/api/flight-info', {
    headers: auth,
    data: { ...body, flightNumber: 'DL9329' },
  });
  expect(direct.status()).toBe(200);
  const headers = { ...auth, 'X-Invitation': token };
  const submit = () => request.post('/api/flight-info', { headers, data: body });
  const results = await Promise.all([submit(), submit()]);
  expect(results.map((r) => r.status()).sort()).toEqual([200, 403]);
  const repeated = await submit();
  expect((await repeated.json()).error.status).toBe('completed');
  await page.goto('/invite#' + token);
  await expect(page.getByRole('heading', { name: 'Check-in complete' })).toBeVisible();
  const next = invite();
  await page.goto('/invite#' + next);
  await page.getByLabel('Password', { exact: true }).fill(newPassword);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL(/\/flight-details$/);
  await fillFlightForm(page, {
    airlineSearch: 'delta',
    flightNumber: 'DL9351',
    arrivalDate: isoDateFromToday(14),
    arrivalTime: '16:01',
    guests: '2',
  });
  await reviewAndSubmit(page);
  await expect(page).toHaveURL(/\/confirmation$/);
  await page.goto('/flight-details');
  await expect(page.getByRole('heading', { name: 'Check-in complete' })).toBeVisible();
});

test('a malformed invitation fails closed and is removed from the URL', async ({ page }) => {
  await page.goto('/invite#invalid');
  await expect(page.getByRole('heading', { name: 'Invalid invitation' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('invalid');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('button', { name: 'Create account' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Back to sign in' }).click();
  await expect(page.getByLabel('Email address')).toBeEditable();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Create account' })).toBeVisible();
});

test('direct signup requires verification and allows access without a link', async ({
  page,
  request,
}) => {
  const email = 'direct-' + Date.now() + '@example.com';
  const password = 'Direct-Test-123!';
  await page.goto('/login');
  const create = page.getByRole('button', { name: 'Create account', exact: true });
  await create.click();
  await page.getByLabel('Full name').fill('Direct Guest');
  await page.getByLabel('Email address').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByLabel('Confirm password').fill(password);
  await create.click();
  await expect(page.getByRole('heading', { name: 'Verify your email' })).toBeVisible();
  await expect(page.getByRole('status')).toContainText('Verification email requested');
  const verified = await request.post(identity + 'update?key=demo-api-key', {
    data: { oobCode: await emailCode(email, 'VERIFY_EMAIL') },
  });
  expect(verified.ok()).toBeTruthy();
  await page.getByRole('button', { name: 'I verified my email' }).click();
  await expect(page).toHaveURL(/\/flight-details$/);
  const link = execFileSync(
    process.execPath,
    ['scripts/create-invitation.mjs', '--local', '--email', 'another@example.com'],
    { encoding: 'utf8' },
  )
    .trim()
    .split('\n')
    .at(-1)!;
  await page.goto('/invite' + new URL(link).hash);
  await expect(page.getByRole('heading', { name: 'Switch accounts' })).toBeVisible();
  await page.goto('/flight-details');
  await expect(page.getByRole('heading', { name: 'Switch accounts' })).toBeVisible();
});

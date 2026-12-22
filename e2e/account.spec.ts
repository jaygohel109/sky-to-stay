import { expect, test } from '@playwright/test';
import { AUTH_EMULATOR, EMULATOR_PROJECT } from './support/accounts';
import { signIn } from './support/helpers';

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
  const email = 'signup-' + Date.now() + '@example.com';
  const password = 'Temporary-Test-123!';
  await page.goto('/login');
  const create = page.getByRole('button', { name: 'Create account', exact: true });
  await create.click();
  await page.getByLabel('Full name').fill('Test Guest');
  await page.getByLabel('Email address').fill(email);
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
  await signIn(page, { email, password: newPassword, displayName: 'Test Guest' });
});

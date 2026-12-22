import { AUTH_EMULATOR, EMULATOR_PROJECT, TRAVELER } from './accounts';

/** Resets the Auth emulator and creates the test traveler. Never touches real Firebase. */
export default async function globalSetup(): Promise<void> {
  if (!/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(AUTH_EMULATOR)) {
    throw new Error(`Refusing to seed a non-local Auth host: ${AUTH_EMULATOR}`);
  }

  const reset = await fetch(`${AUTH_EMULATOR}/emulator/v1/projects/${EMULATOR_PROJECT}/accounts`, {
    method: 'DELETE',
  }).catch(() => null);
  if (!reset?.ok) {
    throw new Error('The Firebase Auth emulator is not running. Use "npm run e2e" to start it.');
  }

  const created = await fetch(
    `${AUTH_EMULATOR}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
      body: JSON.stringify({ ...TRAVELER, emailVerified: true, returnSecureToken: false }),
    },
  );
  if (!created.ok) {
    throw new Error(`Could not create the e2e traveler: ${await created.text()}`);
  }
}

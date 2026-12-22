// Creates a traveler account in the local Firebase Auth emulator for manual testing.
//
//   npm run seed:emulator
//   SEED_EMAIL=me@example.com SEED_PASSWORD='choose-one' npm run seed:emulator
//
// Without SEED_PASSWORD a random password is generated and printed. This only ever talks to
// the emulator (127.0.0.1); real accounts are created in the Firebase console instead.
import { randomBytes } from 'node:crypto';

const host = process.env.FIREBASE_AUTH_EMULATOR_HOST ?? '127.0.0.1:9099';
if (!/^(localhost|127\.0\.0\.1):\d+$/.test(host)) throw new Error('Use the local Auth emulator.');
const email = process.env.SEED_EMAIL ?? 'traveler@example.com';
const password = process.env.SEED_PASSWORD ?? randomBytes(9).toString('base64url');
const displayName = process.env.SEED_DISPLAY_NAME ?? 'Jordan Rivera';

const response = await fetch(
  `http://${host}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-api-key`,
  {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' },
    body: JSON.stringify({
      email,
      password,
      displayName,
      emailVerified: true,
      returnSecureToken: false,
    }),
  },
).catch(() => null);

if (!response) {
  console.error(`Could not reach the Auth emulator at ${host}. Start it with "npm run emulators".`);
  process.exit(1);
}

const body = await response.json();
if (!response.ok) {
  const reason = body?.error?.message ?? response.status;
  console.error(`Could not create ${email}: ${reason}`);
  process.exit(reason === 'EMAIL_EXISTS' ? 0 : 1);
}

console.log(`Emulator account ready:\n  email:    ${email}\n  password: ${password}`);

/**
 * Accounts created in the local Auth emulator before each run. These credentials exist only
 * inside the offline `demo-sky-to-stay` emulator project and grant access to nothing real.
 */
export const TRAVELER = {
  email: 'e2e.traveler@example.com',
  password: 'emulator-only-password',
  displayName: 'Jordan Rivera',
};

export const AUTH_EMULATOR = `http://${process.env['FIREBASE_AUTH_EMULATOR_HOST'] ?? '127.0.0.1:9099'}`;
export const EMULATOR_PROJECT = 'demo-sky-to-stay';
export const MOCK_UPSTREAM = 'http://127.0.0.1:4010';

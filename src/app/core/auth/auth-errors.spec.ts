import { authErrorMessage } from './auth-errors';

describe('authErrorMessage', () => {
  it('uses one generic message for wrong email or password (no account enumeration)', () => {
    const messages = ['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found'].map(
      (code) => authErrorMessage({ code }),
    );
    expect(new Set(messages).size).toBe(1);
    expect(messages[0]).toMatch(/email and password/i);
  });

  it('stays silent when the traveler simply closes the Google popup', () => {
    expect(authErrorMessage({ code: 'auth/popup-closed-by-user' })).toBeNull();
    expect(authErrorMessage({ code: 'auth/cancelled-popup-request' })).toBeNull();
  });

  it('explains blocked popups, rate limiting and network errors', () => {
    expect(authErrorMessage({ code: 'auth/popup-blocked' })).toMatch(/pop-ups/);
    expect(authErrorMessage({ code: 'auth/too-many-requests' })).toMatch(/Too many attempts/);
    expect(authErrorMessage({ code: 'auth/network-request-failed' })).toMatch(
      /internet connection/,
    );
  });

  it('falls back to a generic message for unknown errors without leaking details', () => {
    expect(authErrorMessage(new Error('internal stack details'))).toBe(
      'We couldn’t sign you in. Please try again.',
    );
    expect(authErrorMessage(null)).toBe('We couldn’t sign you in. Please try again.');
  });
});

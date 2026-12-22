/**
 * Translates Firebase Authentication error codes into calm, actionable messages.
 * Returns null for outcomes that need no message (for example, the user closing the popup).
 */
export function authErrorMessage(error: unknown): string | null {
  switch (errorCode(error)) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
    case 'auth/user-cancelled':
      return null;
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'That email and password combination didn’t work. Please check them and try again.';
    case 'auth/email-already-in-use':
      return 'Try signing in with this email or resetting your password.';
    case 'auth/weak-password':
    case 'auth/password-does-not-meet-requirements':
      return 'Choose a stronger password with at least eight characters.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Please contact your vacation representative.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes, or reset your password.';
    case 'auth/network-request-failed':
      return 'We couldn’t connect. Please check your internet connection and try again.';
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google sign-in window. Please allow pop-ups for this site and try again.';
    case 'auth/account-exists-with-different-credential':
      return 'An account already exists with this email. Please sign in with your email and password.';
    case 'auth/operation-not-allowed':
      return 'This sign-in method isn’t available right now. Please try another option.';
    default:
      return 'We couldn’t sign you in. Please try again.';
  }
}

function errorCode(error: unknown): string | null {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const { code } = error as { code: unknown };
    return typeof code === 'string' ? code : null;
  }
  return null;
}

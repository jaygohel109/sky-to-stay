import { InvitationService } from '../services/invitation.service';
import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';

import { AuthService } from '../auth/auth.service';

export const DEFAULT_SIGNED_IN_PATH = '/flight-details';

/**
 * Allows access only to signed-in travelers. Waits for Firebase to restore any persisted
 * session before deciding, so a page refresh never flashes the login screen.
 */
export const authGuard: CanActivateFn = async (_route, state) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const invitation = inject(InvitationService);
  await auth.whenReady();
  if (
    state.url.split('?')[0] === '/confirmation' &&
    auth.isAuthenticated() &&
    invitation.authorizedUid() === auth.user()?.uid
  )
    return true;
  return auth.isAuthenticated() && (await invitation.check())
    ? true
    : router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};

/** Keeps signed-in travelers away from the login page. */
export const guestGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const invitation = inject(InvitationService);
  await auth.whenReady();
  return (await invitation.check()) ? router.parseUrl(DEFAULT_SIGNED_IN_PATH) : true;
};

/** Sends `/` to the right starting point for the current authentication state. */
export const landingRedirectGuard: CanActivateFn = async () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  await auth.whenReady();
  return router.parseUrl(auth.isAuthenticated() ? DEFAULT_SIGNED_IN_PATH : '/login');
};

/**
 * Accepts only same-app absolute paths as post-login destinations, preventing open redirects
 * such as `//evil.example` or `https://evil.example`.
 */
export function safeReturnUrl(returnUrl: string | null | undefined): string {
  if (
    !returnUrl ||
    !returnUrl.startsWith('/') ||
    returnUrl.startsWith('//') ||
    returnUrl.includes('\\')
  ) {
    return DEFAULT_SIGNED_IN_PATH;
  }
  return returnUrl.startsWith('/login') ? DEFAULT_SIGNED_IN_PATH : returnUrl;
}

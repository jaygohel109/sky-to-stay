import { InvitationService } from '../services/invitation.service';
import type { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { from, switchMap } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';

/**
 * Attaches the signed-in user's Firebase ID token to requests for the application's own API.
 * Requests to any other origin or path are passed through untouched, so the token never leaks.
 */
export const authTokenInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith(`${environment.apiBaseUrl}/`)) {
    return next(request);
  }
  const auth = inject(AuthService);
  const invite = inject(InvitationService);
  const link = request.url === environment.apiBaseUrl + '/flight-info' ? invite.token : null;
  return from(auth.getIdToken()).pipe(
    switchMap((token) =>
      next(
        token
          ? request.clone({
              setHeaders: {
                Authorization: `Bearer ${token}`,
                ...(link ? { 'X-Invitation': link } : {}),
              },
            })
          : request,
      ),
    ),
  );
};

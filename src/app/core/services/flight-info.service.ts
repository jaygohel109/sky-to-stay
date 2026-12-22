import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable, InjectionToken } from '@angular/core';
import { firstValueFrom, timeout, TimeoutError } from 'rxjs';

import { environment } from '../../../environments/environment';
import type {
  FlightInfoPayload,
  SubmissionError,
  SubmissionErrorKind,
  SubmissionResult,
} from '../models/flight-info.models';

/**
 * Client-side ceiling for a submission. It is deliberately longer than the server's upstream
 * timeout (15 s) so the server normally answers first with a precise outcome.
 */
export const SUBMISSION_TIMEOUT_MS = new InjectionToken<number>('SUBMISSION_TIMEOUT_MS', {
  providedIn: 'root',
  factory: () => 25_000,
});

const MESSAGES: Record<SubmissionErrorKind, Omit<SubmissionError, 'kind'>> = {
  invitation: {
    title: 'Check your invitation',
    message:
      'Reopen the original invitation to check its status. If it has expired, contact your vacation representative.',
  },
  'session-expired': {
    title: 'Please sign in again',
    message:
      'We couldn’t verify your sign-in. Please sign out, sign back in, and submit your details again.',
  },
  invalid: {
    title: 'Some details need another look',
    message: 'We couldn’t accept some of the details provided. Please review them and try again.',
  },
  rejected: {
    title: 'We couldn’t accept these details',
    message:
      'Our reservations system didn’t accept this submission. Please double-check your flight details and try again.',
  },
  unavailable: {
    title: 'Our reservations system is busy',
    message:
      'We couldn’t send your details right now. Your entries are saved below — please try again in a moment.',
  },
  uncertain: {
    title: 'We couldn’t confirm your submission',
    message:
      'Your details may have been received. Contact your vacation representative before trying again.',
  },
  offline: {
    title: 'You appear to be offline',
    message: 'We couldn’t reach Sky to Stay. Check your internet connection, then try again.',
  },
  unknown: {
    title: 'Something went wrong',
    message: 'We couldn’t submit your details. Your entries are saved below — please try again.',
  },
};

/**
 * Sends flight details to the authenticated Sky to Stay API proxy.
 *
 * Failed submissions are never retried automatically: if the upstream API accepted the request
 * but the response was lost, a retry would create a duplicate.
 */
@Injectable({ providedIn: 'root' })
export class FlightInfoService {
  private readonly http = inject(HttpClient);
  private readonly timeoutMs = inject(SUBMISSION_TIMEOUT_MS);

  async submit(payload: FlightInfoPayload): Promise<SubmissionResult> {
    try {
      await firstValueFrom(
        this.http
          .post<unknown>(`${environment.apiBaseUrl}/flight-info`, payload)
          .pipe(timeout(this.timeoutMs)),
      );
      return { ok: true };
    } catch (error: unknown) {
      return { ok: false, error: toSubmissionError(error) };
    }
  }
}

export function toSubmissionError(error: unknown): SubmissionError {
  const kind = classify(error);
  return { kind, ...MESSAGES[kind] };
}

function classify(error: unknown): SubmissionErrorKind {
  if (error instanceof TimeoutError) return 'uncertain';
  if (!(error instanceof HttpErrorResponse)) return 'unknown';

  switch (error.status) {
    case 0:
      return 'offline';
    case 403:
      return errorCodeOf(error.error) === 'INVITATION_REQUIRED' ? 'invitation' : 'session-expired';
    case 401:
      return 'session-expired';
    case 400:
    case 422:
      return 'invalid';
    case 504:
      return 'uncertain';
    case 502:
      return errorCodeOf(error.error) === 'UPSTREAM_REJECTED' ? 'rejected' : 'unavailable';
    case 429:
    case 500:
    case 503:
      return 'unavailable';
    default:
      return 'unknown';
  }
}

/** Reads `{ error: { code } }` defensively; any other body shape yields null. */
function errorCodeOf(body: unknown): string | null {
  if (typeof body !== 'object' || body === null || !('error' in body)) return null;
  const inner = (body as { error: unknown }).error;
  if (typeof inner !== 'object' || inner === null || !('code' in inner)) return null;
  const code = (inner as { code: unknown }).code;
  return typeof code === 'string' ? code : null;
}

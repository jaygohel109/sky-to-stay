import { reserveInvitation, type Traveler, type Reservation } from './invitations';
import { validateFlightInfo, type FieldError, type FlightInfoPayload } from './flight-info';
import type { UpstreamOutcome } from './upstream';

/** Minimal request/response shapes so the handler can be unit tested without Express. */
export interface RequestLike {
  method: string;
  headers: Record<string, string | string[] | undefined>;
  body: unknown;
}

export interface ResponseLike {
  status(code: number): ResponseLike;
  set(field: string, value: string): ResponseLike;
  json(body: unknown): unknown;
}

export interface LoggerLike {
  info(message: string, data?: Record<string, unknown>): void;
  warn(message: string, data?: Record<string, unknown>): void;
  error(message: string, data?: Record<string, unknown>): void;
}

export interface FlightInfoHandlerDeps {
  /** Verifies a Firebase ID token and resolves the caller's uid, or rejects. */
  verifyIdToken(idToken: string): Promise<Traveler>;
  forward(payload: FlightInfoPayload): Promise<UpstreamOutcome>;
  logger: LoggerLike;
  now?: () => Date;
}

export type ErrorCode =
  | 'METHOD_NOT_ALLOWED'
  | 'UNSUPPORTED_MEDIA_TYPE'
  | 'VERIFICATION_REQUIRED'
  | 'UNAUTHENTICATED'
  | 'INVALID_PAYLOAD'
  | 'UPSTREAM_REJECTED'
  | 'UPSTREAM_UNAVAILABLE'
  | 'UPSTREAM_TIMEOUT'
  | 'INTERNAL';

/** Fixed, user-safe messages. Upstream or internal error details are never returned. */
const ERROR_MESSAGES: Record<ErrorCode, string> = {
  METHOD_NOT_ALLOWED: 'Only POST requests are supported.',
  UNSUPPORTED_MEDIA_TYPE: 'Requests must be sent as JSON.',
  VERIFICATION_REQUIRED: 'Please verify your email before submitting flight details.',
  UNAUTHENTICATED: 'Please sign in to submit your flight details.',
  INVALID_PAYLOAD: 'Some flight details are missing or invalid.',
  UPSTREAM_REJECTED: 'The reservations system could not accept these flight details.',
  UPSTREAM_UNAVAILABLE: 'The reservations system is temporarily unavailable.',
  UPSTREAM_TIMEOUT: 'The reservations system did not respond in time.',
  INTERNAL: 'Something went wrong while submitting your flight details.',
};

const BEARER_PATTERN = /^Bearer\s+([A-Za-z0-9._-]+)$/;

export function createFlightInfoHandler(deps: FlightInfoHandlerDeps) {
  const now = deps.now ?? (() => new Date());

  return async (req: RequestLike, res: ResponseLike): Promise<void> => {
    res.set('Cache-Control', 'no-store');

    if (req.method !== 'POST') {
      res.set('Allow', 'POST');
      sendError(res, 405, 'METHOD_NOT_ALLOWED');
      return;
    }

    if (!isJson(req.headers['content-type'])) {
      sendError(res, 415, 'UNSUPPORTED_MEDIA_TYPE');
      return;
    }

    const idToken = extractBearerToken(req.headers['authorization']);
    if (!idToken) {
      sendError(res, 401, 'UNAUTHENTICATED');
      return;
    }

    let user: Traveler;
    try {
      user = await deps.verifyIdToken(idToken);
      if (!user.verified && !user.reviewer) {
        sendError(res, 403, 'VERIFICATION_REQUIRED');
        return;
      }
    } catch {
      deps.logger.warn('flight_info.auth_rejected');
      sendError(res, 401, 'UNAUTHENTICATED');
      return;
    }

    const uid = user.uid;
    const validation = validateFlightInfo(req.body, now());
    if (!validation.ok) {
      // Field names and error codes only — submitted values are never logged.
      deps.logger.info('flight_info.invalid_payload', { uid, errors: validation.errors });
      sendError(res, 400, 'INVALID_PAYLOAD', validation.errors);
      return;
    }

    const invited = !!req.headers['x-invitation'];
    let reservation: Reservation;
    try {
      reservation = await reserveInvitation(req.headers['x-invitation'], user);
    } catch {
      sendError(res, 503, 'UPSTREAM_UNAVAILABLE');
      return;
    }
    if (!reservation.ok) {
      res.status(403).json({ error: { code: 'INVITATION_REQUIRED', status: reservation.status } });
      return;
    }

    let outcome: UpstreamOutcome;
    try {
      outcome = await deps.forward(validation.value);
    } catch {
      deps.logger.error('flight_info.forward_failed', { uid });
      if (invited) {
        await reservation
          .finish({ kind: 'timeout' })
          .catch(() => deps.logger.error('flight_info.invitation_update_failed', { uid }));
        sendError(res, 504, 'UPSTREAM_TIMEOUT');
      } else sendError(res, 500, 'INTERNAL');
      return;
    }

    try {
      await reservation.finish(outcome);
    } catch {
      // Keep the processing lock rather than risk a duplicate POST.
      deps.logger.error('flight_info.invitation_update_failed', { uid });
    }
    switch (outcome.kind) {
      case 'accepted':
        deps.logger.info('flight_info.accepted', { uid, upstreamStatus: outcome.status });
        res.status(200).json({ status: 'received' });
        return;
      case 'rejected':
        deps.logger.warn('flight_info.upstream_rejected', { uid, upstreamStatus: outcome.status });
        sendError(res, 502, 'UPSTREAM_REJECTED');
        return;
      case 'unavailable':
        deps.logger.error('flight_info.upstream_unavailable', {
          uid,
          upstreamStatus: outcome.status ?? null,
        });
        if (invited && outcome.status !== 429) {
          sendError(res, 504, 'UPSTREAM_TIMEOUT');
          return;
        }
        sendError(res, 502, 'UPSTREAM_UNAVAILABLE');
        return;
      case 'timeout':
        deps.logger.error('flight_info.upstream_timeout', { uid });
        sendError(res, 504, 'UPSTREAM_TIMEOUT');
        return;
    }
  };
}

function sendError(
  res: ResponseLike,
  status: number,
  code: ErrorCode,
  fields?: FieldError[],
): void {
  res.status(status).json({
    error: { code, message: ERROR_MESSAGES[code], ...(fields ? { fields } : {}) },
  });
}

function extractBearerToken(header: string | string[] | undefined): string | null {
  if (typeof header !== 'string') return null;
  return BEARER_PATTERN.exec(header.trim())?.[1] ?? null;
}

function isJson(contentType: string | string[] | undefined): boolean {
  return typeof contentType === 'string' && /^application\/json\b/i.test(contentType.trim());
}

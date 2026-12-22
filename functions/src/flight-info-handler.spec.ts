import { beforeEach, describe, expect, it, vi } from 'vitest';

import {
  createFlightInfoHandler,
  type FlightInfoHandlerDeps,
  type LoggerLike,
  type RequestLike,
  type ResponseLike,
} from './flight-info-handler';
import type { UpstreamOutcome } from './upstream';

const NOW = new Date(Date.UTC(2027, 2, 10, 15, 0, 0));

const validBody = {
  airline: 'Southwest Airlines',
  arrivalDate: '2027-04-01',
  arrivalTime: '18:45',
  flightNumber: 'wn 2210',
  numOfGuests: 4,
  comments: 'Traveling with a wheelchair.',
};

class FakeResponse implements ResponseLike {
  statusCode = 200;
  headers: Record<string, string> = {};
  body: unknown;
  status(code: number) {
    this.statusCode = code;
    return this;
  }
  set(field: string, value: string) {
    this.headers[field] = value;
    return this;
  }
  json(body: unknown) {
    this.body = body;
    return this;
  }
}

function request(overrides: Partial<RequestLike> = {}): RequestLike {
  return {
    method: 'POST',
    headers: { authorization: 'Bearer valid.id.token', 'content-type': 'application/json' },
    body: validBody,
    ...overrides,
  };
}

describe('flight info handler', () => {
  let deps: {
    verifyIdToken: ReturnType<typeof vi.fn<FlightInfoHandlerDeps['verifyIdToken']>>;
    forward: ReturnType<typeof vi.fn<FlightInfoHandlerDeps['forward']>>;
    logger: Record<keyof LoggerLike, ReturnType<typeof vi.fn<LoggerLike['info']>>>;
  };
  let handle: ReturnType<typeof createFlightInfoHandler>;

  beforeEach(() => {
    deps = {
      verifyIdToken: vi
        .fn<FlightInfoHandlerDeps['verifyIdToken']>()
        .mockResolvedValue({ uid: 'user-123', verified: true, reviewer: true }),
      forward: vi
        .fn<FlightInfoHandlerDeps['forward']>()
        .mockResolvedValue({ kind: 'accepted', status: 200 }),
      logger: {
        info: vi.fn<LoggerLike['info']>(),
        warn: vi.fn<LoggerLike['warn']>(),
        error: vi.fn<LoggerLike['error']>(),
      },
    };
    handle = createFlightInfoHandler({ ...deps, now: () => NOW });
  });

  async function run(req: RequestLike) {
    const res = new FakeResponse();
    await handle(req, res);
    return res;
  }

  describe('authentication', () => {
    it('rejects requests without an Authorization header', async () => {
      const res = await run(request({ headers: { 'content-type': 'application/json' } }));
      expect(res.statusCode).toBe(401);
      expect(res.body).toMatchObject({ error: { code: 'UNAUTHENTICATED' } });
      expect(deps.verifyIdToken).not.toHaveBeenCalled();
      expect(deps.forward).not.toHaveBeenCalled();
    });

    it('rejects malformed Authorization headers', async () => {
      for (const authorization of ['valid.id.token', 'Basic abc', 'Bearer ', 'Bearer a b']) {
        const res = await run(
          request({ headers: { authorization, 'content-type': 'application/json' } }),
        );
        expect(res.statusCode).toBe(401);
      }
      expect(deps.forward).not.toHaveBeenCalled();
    });

    it('rejects tokens that fail Firebase verification', async () => {
      deps.verifyIdToken.mockRejectedValue(new Error('auth/id-token-expired'));
      const res = await run(request());
      expect(res.statusCode).toBe(401);
      expect(res.body).toMatchObject({ error: { code: 'UNAUTHENTICATED' } });
      expect(deps.forward).not.toHaveBeenCalled();
    });

    it('denies unverified accounts before forwarding', async () => {
      deps.verifyIdToken.mockResolvedValue({ uid: 'unverified', verified: false, reviewer: false });
      const res = await run(request());
      expect(res.statusCode).toBe(403);
      expect(res.body).toMatchObject({ error: { code: 'VERIFICATION_REQUIRED' } });
      expect(deps.forward).not.toHaveBeenCalled();
    });

    it('accepts direct submissions from verified travelers', async () => {
      deps.verifyIdToken.mockResolvedValue({ uid: 'traveler', verified: true, reviewer: false });
      expect((await run(request())).statusCode).toBe(200);
      expect(deps.forward).toHaveBeenCalledOnce();
    });

    it.each(['', 'malformed'])(
      'never treats a supplied invalid invitation as direct access (%s)',
      async (token) => {
        deps.verifyIdToken.mockResolvedValue({ uid: 'traveler', verified: true, reviewer: false });
        const res = await run(
          request({ headers: { ...request().headers, 'x-invitation': token } }),
        );
        expect(res.statusCode).toBe(403);
        expect(deps.forward).not.toHaveBeenCalled();
      },
    );

    it('verifies the bearer token before forwarding', async () => {
      await run(request());
      expect(deps.verifyIdToken).toHaveBeenCalledWith('valid.id.token');
    });
  });

  describe('request validation', () => {
    it('only allows POST', async () => {
      const res = await run(request({ method: 'GET' }));
      expect(res.statusCode).toBe(405);
      expect(res.headers['Allow']).toBe('POST');
    });

    it('requires a JSON content type', async () => {
      const res = await run(
        request({
          headers: { authorization: 'Bearer valid.id.token', 'content-type': 'text/plain' },
        }),
      );
      expect(res.statusCode).toBe(415);
    });

    it('rejects invalid payloads with field-level codes and never forwards them', async () => {
      const res = await run(request({ body: { ...validBody, numOfGuests: 0, extra: 'x' } }));
      expect(res.statusCode).toBe(400);
      expect(res.body).toEqual({
        error: {
          code: 'INVALID_PAYLOAD',
          message: expect.any(String),
          fields: [
            { field: 'body', code: 'unexpected_property' },
            { field: 'numOfGuests', code: 'out_of_range' },
          ],
        },
      });
      expect(deps.forward).not.toHaveBeenCalled();
    });

    it('forwards only the normalized contract properties', async () => {
      await run(request());
      expect(deps.forward).toHaveBeenCalledWith({
        airline: 'Southwest Airlines',
        arrivalDate: '2027-04-01',
        arrivalTime: '18:45',
        flightNumber: 'WN2210',
        numOfGuests: 4,
        comments: 'Traveling with a wheelchair.',
      });
    });
  });

  describe('upstream outcomes', () => {
    const cases: [UpstreamOutcome, number, string | null][] = [
      [{ kind: 'accepted', status: 200 }, 200, null],
      [{ kind: 'rejected', status: 400 }, 502, 'UPSTREAM_REJECTED'],
      [{ kind: 'unavailable', status: 503 }, 502, 'UPSTREAM_UNAVAILABLE'],
      [{ kind: 'unavailable' }, 502, 'UPSTREAM_UNAVAILABLE'],
      [{ kind: 'timeout' }, 504, 'UPSTREAM_TIMEOUT'],
    ];

    it.each(cases)('maps %j to HTTP %i', async (outcome, status, code) => {
      deps.forward.mockResolvedValue(outcome);
      const res = await run(request());
      expect(res.statusCode).toBe(status);
      expect(res.body).toEqual(
        code ? { error: { code, message: expect.any(String) } } : { status: 'received' },
      );
    });

    it('returns a generic error when forwarding throws unexpectedly', async () => {
      deps.forward.mockRejectedValue(new Error('secret internal detail'));
      const res = await run(request());
      expect(res.statusCode).toBe(500);
      expect(JSON.stringify(res.body)).not.toContain('secret internal detail');
    });
  });

  it('never caches responses', async () => {
    const res = await run(request());
    expect(res.headers['Cache-Control']).toBe('no-store');
  });

  it('does not log submitted travel details or tokens', async () => {
    await run(request());
    await run(request({ body: { ...validBody, numOfGuests: -1 } }));
    const logged = JSON.stringify([
      ...deps.logger.info.mock.calls,
      ...deps.logger.warn.mock.calls,
      ...deps.logger.error.mock.calls,
    ]);
    for (const secretish of ['Southwest', 'WN2210', '2027-04-01', 'wheelchair', 'valid.id.token']) {
      expect(logged).not.toContain(secretish);
    }
  });
});

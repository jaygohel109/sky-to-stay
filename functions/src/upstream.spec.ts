import { describe, expect, it, vi } from 'vitest';

import type { FlightInfoPayload } from './flight-info';
import {
  assertSafeUpstreamUrl,
  sendToUpstream,
  type FetchLike,
  type UpstreamConfig,
} from './upstream';

const payload: FlightInfoPayload = {
  airline: 'JetBlue',
  arrivalDate: '2027-04-01',
  arrivalTime: '09:05',
  flightNumber: 'B6123',
  numOfGuests: 3,
};

const config: UpstreamConfig = {
  url: 'https://upstream.example.test/flightInfo',
  token: 'dG9rZW4tdGhhdC1tdXN0LW5vdC1iZS1kZWNvZGVk==',
  candidate: 'Jay Gohel',
  timeoutMs: 1_000,
};

function respondWith(status: number, body: string | null = '{}') {
  return vi.fn<FetchLike>().mockResolvedValue(new Response(body, { status }));
}

describe('sendToUpstream', () => {
  it('POSTs the exact payload with the required headers and the token untouched', async () => {
    const fetchImpl = respondWith(200);

    await sendToUpstream(payload, config, fetchImpl);

    expect(fetchImpl).toHaveBeenCalledOnce();
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe(config.url);
    expect(init.method).toBe('POST');
    expect(init.headers).toEqual({
      'Content-Type': 'application/json',
      candidate: 'Jay Gohel',
      token: config.token,
    });
    expect(JSON.parse(init.body as string)).toEqual(payload);
    expect(init.redirect).toBe('error');
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('treats any 2xx status as accepted without relying on the response body', async () => {
    await expect(sendToUpstream(payload, config, respondWith(200, 'not json'))).resolves.toEqual({
      kind: 'accepted',
      status: 200,
    });
    await expect(sendToUpstream(payload, config, respondWith(204, null))).resolves.toEqual({
      kind: 'accepted',
      status: 204,
    });
  });

  it.each([401, 403, 404])('does not blame the traveler for upstream HTTP %i', async (status) => {
    await expect(sendToUpstream(payload, config, respondWith(status))).resolves.toEqual({
      kind: 'unavailable',
      status,
    });
  });

  it('distinguishes invalid details from service failures', async () => {
    await expect(sendToUpstream(payload, config, respondWith(400))).resolves.toEqual({
      kind: 'rejected',
      status: 400,
    });
    await expect(sendToUpstream(payload, config, respondWith(500))).resolves.toEqual({
      kind: 'unavailable',
      status: 500,
    });
    await expect(sendToUpstream(payload, config, respondWith(429))).resolves.toEqual({
      kind: 'unavailable',
      status: 429,
    });
  });

  it('reports a timeout distinctly because the request may already have been processed', async () => {
    const fetchImpl = vi
      .fn<FetchLike>()
      .mockRejectedValue(new DOMException('The operation timed out.', 'TimeoutError'));
    await expect(sendToUpstream(payload, config, fetchImpl)).resolves.toEqual({ kind: 'timeout' });
  });

  it('aborts a hanging upstream request after the configured timeout', async () => {
    const hanging: FetchLike = (_url, init) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(init.signal?.reason));
      });
    await expect(sendToUpstream(payload, { ...config, timeoutMs: 20 }, hanging)).resolves.toEqual({
      kind: 'timeout',
    });
  });

  it('reports network failures as unavailable', async () => {
    const fetchImpl = vi.fn<FetchLike>().mockRejectedValue(new TypeError('fetch failed'));
    await expect(sendToUpstream(payload, config, fetchImpl)).resolves.toEqual({
      kind: 'unavailable',
    });
  });
});

describe('assertSafeUpstreamUrl', () => {
  it('allows HTTPS and loopback HTTP for emulator testing', () => {
    expect(() =>
      assertSafeUpstreamUrl('https://us-central1-crm-sdk.cloudfunctions.net/x'),
    ).not.toThrow();
    expect(() => assertSafeUpstreamUrl('http://127.0.0.1:4010/flightInfoChallenge')).not.toThrow();
  });

  it('refuses plain HTTP to remote hosts and invalid URLs', () => {
    expect(() => assertSafeUpstreamUrl('http://example.com/x')).toThrow(/HTTPS/);
    expect(() => assertSafeUpstreamUrl('not a url')).toThrow(/valid URL/);
  });
});

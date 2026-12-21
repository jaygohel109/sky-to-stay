import type { FlightInfoPayload } from './flight-info';

export interface UpstreamConfig {
  url: string;
  /** Forwarded exactly as stored in Secret Manager — never decoded or transformed. */
  token: string;
  candidate: string;
  timeoutMs: number;
}

/**
 * Outcome of forwarding a submission. The upstream response body is intentionally ignored:
 * its schema is undocumented, so success is determined solely by the HTTP status code and
 * nothing from the upstream body is ever passed back to the browser.
 */
export type UpstreamOutcome =
  | { kind: 'accepted'; status: number }
  | { kind: 'rejected'; status: number }
  | { kind: 'unavailable'; status?: number }
  /** The request may or may not have been processed upstream. */
  | { kind: 'timeout' };

export type FetchLike = (input: string, init: RequestInit) => Promise<Response>;

export async function sendToUpstream(
  payload: FlightInfoPayload,
  config: UpstreamConfig,
  fetchImpl: FetchLike = fetch,
): Promise<UpstreamOutcome> {
  let response: Response;
  try {
    response = await fetchImpl(config.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        candidate: config.candidate,
        token: config.token,
      },
      body: JSON.stringify(payload),
      redirect: 'error',
      signal: AbortSignal.timeout(config.timeoutMs),
    });
  } catch (error: unknown) {
    return isTimeout(error) ? { kind: 'timeout' } : { kind: 'unavailable' };
  }

  // Release the connection without buffering an untrusted, undocumented body.
  await response.body?.cancel().catch(() => undefined);

  if (response.ok) return { kind: 'accepted', status: response.status };
  if (response.status === 400 || response.status === 422) {
    return { kind: 'rejected', status: response.status };
  }
  return { kind: 'unavailable', status: response.status };
}

function isTimeout(error: unknown): boolean {
  return error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
}

/**
 * Guards against a misconfigured upstream URL leaking the API token: only HTTPS is allowed,
 * except plain HTTP to a loopback host for local emulator testing with a mock server.
 */
export function assertSafeUpstreamUrl(rawUrl: string): void {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error('MONSTER_API_URL is not a valid URL.');
  }
  const isLoopback = url.hostname === '127.0.0.1' || url.hostname === 'localhost';
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLoopback)) {
    throw new Error('MONSTER_API_URL must use HTTPS.');
  }
}

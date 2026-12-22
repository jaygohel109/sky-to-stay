import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import type { FlightInfoPayload, SubmissionErrorKind } from '../models/flight-info.models';
import { FlightInfoService, SUBMISSION_TIMEOUT_MS } from './flight-info.service';

const payload: FlightInfoPayload = {
  airline: 'Delta Air Lines',
  arrivalDate: '2027-04-01',
  arrivalTime: '14:30',
  flightNumber: 'DL1234',
  numOfGuests: 2,
  comments: 'Two car seats, please.',
};

describe('FlightInfoService', () => {
  let service: FlightInfoService;
  let controller: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: SUBMISSION_TIMEOUT_MS, useValue: 50 },
      ],
    });
    service = TestBed.inject(FlightInfoService);
    controller = TestBed.inject(HttpTestingController);
  });

  afterEach(() => controller.verify());

  it('POSTs the payload unchanged to the same-origin API proxy', async () => {
    const result = service.submit(payload);
    const request = controller.expectOne('/api/flight-info');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual(payload);
    request.flush({ status: 'received' });
    await expect(result).resolves.toEqual({ ok: true });
  });

  it('treats any 2xx response as success without depending on the response body', async () => {
    const result = service.submit(payload);
    controller.expectOne('/api/flight-info').flush(null, { status: 204, statusText: 'No Content' });
    await expect(result).resolves.toEqual({ ok: true });
  });

  const cases: [number, string | object | null, SubmissionErrorKind][] = [
    [403, { error: { code: 'INVITATION_REQUIRED' } }, 'invitation'],
    [401, { error: { code: 'UNAUTHENTICATED' } }, 'session-expired'],
    [400, { error: { code: 'INVALID_PAYLOAD' } }, 'invalid'],
    [502, { error: { code: 'UPSTREAM_REJECTED' } }, 'rejected'],
    [502, { error: { code: 'UPSTREAM_UNAVAILABLE' } }, 'unavailable'],
    [502, '<html>Bad gateway</html>', 'unavailable'],
    [503, null, 'unavailable'],
    [504, { error: { code: 'UPSTREAM_TIMEOUT' } }, 'uncertain'],
    [418, { unexpected: true }, 'unknown'],
  ];

  it.each(cases)('maps HTTP %i (%j) to a %s error', async (status, body, kind) => {
    const result = service.submit(payload);
    controller.expectOne('/api/flight-info').flush(body, { status, statusText: 'Error' });
    const outcome = await result;
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.error.kind).toBe(kind);
      expect(outcome.error.message).not.toContain('Bad gateway');
    }
  });

  it('reports network failures as offline', async () => {
    const result = service.submit(payload);
    controller.expectOne('/api/flight-info').error(new ProgressEvent('error'), { status: 0 });
    const outcome = await result;
    expect(!outcome.ok && outcome.error.kind).toBe('offline');
  });

  it('times out as "uncertain" and never retries automatically', async () => {
    const outcome = await service.submit(payload);
    expect(!outcome.ok && outcome.error.kind).toBe('uncertain');
    // The timed-out request was cancelled and no second request was made.
    const requests = controller.match('/api/flight-info');
    expect(requests.length).toBe(1);
    expect(requests[0].cancelled).toBe(true);
  });
});

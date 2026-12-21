import { TestBed } from '@angular/core/testing';

import { FakeAuthClient, TEST_USER } from '../../../testing/fake-auth-client';
import { AuthClient } from '../auth/auth-client';
import type { FlightInfoPayload } from '../models/flight-info.models';
import { SubmissionStateService } from './submission-state.service';

const details: FlightInfoPayload = {
  airline: 'Southwest Airlines',
  arrivalDate: '2027-04-01',
  arrivalTime: '18:45',
  flightNumber: 'WN2210',
  numOfGuests: 4,
  comments: 'Wheelchair assistance requested.',
};

describe('SubmissionStateService', () => {
  let client: FakeAuthClient;

  function create() {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: AuthClient, useValue: client }] });
    return TestBed.inject(SubmissionStateService);
  }

  beforeEach(() => {
    sessionStorage.clear();
    client = new FakeAuthClient();
  });

  it('holds the confirmed submission in memory only', () => {
    const state = create();
    client.emit(TEST_USER);
    state.recordSuccess(details, new Date('2027-03-10T15:00:00Z'));

    expect(state.confirmed()?.details).toEqual(details);
    const stored = JSON.stringify({ ...sessionStorage });
    for (const value of ['Southwest', 'WN2210', '2027-04-01', 'Wheelchair']) {
      expect(stored).not.toContain(value);
    }
  });

  it('forgets flight details after a refresh but remembers that a submission happened', () => {
    create().recordSuccess(details);
    client.emit(TEST_USER);
    const afterRefresh = create();
    client.emit(TEST_USER);

    expect(afterRefresh.confirmed()).toBeNull();
    // The user was not known yet when recording above, so nothing was remembered.
    expect(afterRefresh.previousSubmissionAt()).toBeNull();

    client.emit(TEST_USER);
    afterRefresh.recordSuccess(details, new Date('2027-03-10T15:00:00Z'));
    const again = create();
    client.emit(TEST_USER);
    expect(again.previousSubmissionAt()?.toISOString()).toBe('2027-03-10T15:00:00.000Z');
  });

  it('does not show another traveler’s submission notice', () => {
    const state = create();
    client.emit(TEST_USER);
    state.recordSuccess(details);
    client.emit({ ...TEST_USER, uid: 'someone-else' });
    expect(state.previousSubmissionAt()).toBeNull();
  });

  it('clears everything on sign-out', () => {
    const state = create();
    client.emit(TEST_USER);
    state.recordSuccess(details);
    state.clear();
    expect(state.confirmed()).toBeNull();
    expect(state.previousSubmissionAt()).toBeNull();
    expect(sessionStorage.length).toBe(0);
  });

  it('ignores malformed stored data', () => {
    sessionStorage.setItem('sky-to-stay.submission-receipt', '{not json');
    const state = create();
    client.emit(TEST_USER);
    expect(state.previousSubmissionAt()).toBeNull();
  });
});

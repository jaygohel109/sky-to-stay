import { TestBed } from '@angular/core/testing';
import {
  provideRouter,
  Router,
  UrlTree,
  type ActivatedRouteSnapshot,
  type RouterStateSnapshot,
} from '@angular/router';

import { FakeAuthClient, TEST_USER } from '../../../testing/fake-auth-client';
import { AuthClient } from '../auth/auth-client';
import { SubmissionStateService } from '../services/submission-state.service';
import { confirmationGuard } from './confirmation.guard';
import { unsavedChangesGuard, type HasUnsavedChanges } from './unsaved-changes.guard';

describe('confirmationGuard', () => {
  beforeEach(() => {
    sessionStorage.clear();
    const client = new FakeAuthClient();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthClient, useValue: client }],
    });
    client.emit(TEST_USER);
  });

  const run = () =>
    TestBed.runInInjectionContext(() =>
      confirmationGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );

  it('redirects direct visits without a submission in this session to the form', () => {
    const result = run() as UrlTree;
    expect(TestBed.inject(Router).serializeUrl(result)).toBe('/flight-details');
  });

  it('allows the confirmation page right after a successful submission', () => {
    TestBed.inject(SubmissionStateService).recordSuccess({
      airline: 'JetBlue',
      arrivalDate: '2027-04-01',
      arrivalTime: '09:00',
      flightNumber: 'B6123',
      numOfGuests: 2,
    });
    expect(run()).toBe(true);
  });
});

describe('unsavedChangesGuard', () => {
  const run = (dirty: boolean) =>
    TestBed.runInInjectionContext(() =>
      unsavedChangesGuard(
        { hasUnsavedChanges: () => dirty } satisfies HasUnsavedChanges,
        {} as ActivatedRouteSnapshot,
        {} as RouterStateSnapshot,
        {} as RouterStateSnapshot,
      ),
    );

  afterEach(() => vi.restoreAllMocks());

  it('lets travelers leave a pristine form without asking', () => {
    const confirm = vi.spyOn(window, 'confirm');
    expect(run(false)).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('asks before discarding unsaved input and respects the answer', () => {
    vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    expect(run(true)).toBe(false);
    expect(run(true)).toBe(true);
  });
});

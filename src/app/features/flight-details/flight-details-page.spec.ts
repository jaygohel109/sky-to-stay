import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import {
  buttonByText,
  deferred,
  query,
  settle,
  stubDialogElement,
  typeInto,
} from '../../../testing/dom';
import { FakeAuthClient, TEST_USER } from '../../../testing/fake-auth-client';
import { AuthClient } from '../../core/auth/auth-client';
import type { SubmissionResult } from '../../core/models/flight-info.models';
import { FlightInfoService, toSubmissionError } from '../../core/services/flight-info.service';
import { SubmissionStateService } from '../../core/services/submission-state.service';
import { toIsoDate } from '../../shared/utilities/date-time';
import { FlightDetailsPage } from './flight-details-page';

function futureDate(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return toIsoDate(date);
}

describe('FlightDetailsPage', () => {
  let fixture: ComponentFixture<FlightDetailsPage>;
  let root: HTMLElement;
  let submit: ReturnType<typeof vi.fn<(payload: unknown) => Promise<SubmissionResult>>>;
  let navigate: ReturnType<typeof vi.spyOn>;
  const arrivalDate = futureDate(30);

  beforeEach(async () => {
    stubDialogElement();
    sessionStorage.clear();
    const client = new FakeAuthClient();
    client.emit(TEST_USER);
    submit = vi
      .fn<(payload: unknown) => Promise<SubmissionResult>>()
      .mockResolvedValue({ ok: true });

    TestBed.configureTestingModule({
      imports: [FlightDetailsPage],
      providers: [
        provideRouter([]),
        { provide: AuthClient, useValue: client },
        { provide: FlightInfoService, useValue: { submit } },
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(FlightDetailsPage);
    root = fixture.nativeElement;
    await fixture.whenStable();
  });

  async function fillValidForm(overrides: Partial<Record<string, string>> = {}) {
    const values: Record<string, string> = {
      airline: 'Delta Air Lines',
      flightNumber: 'dl 1234',
      arrivalDate,
      arrivalTime: '14:30',
      numOfGuests: '3',
      comments: '',
      ...overrides,
    };
    for (const [id, value] of Object.entries(values)) {
      typeInto(query<HTMLInputElement>(root, `#${id}`), value);
    }
    await fixture.whenStable();
  }

  async function openReview() {
    buttonByText(root, /Review details/).click();
    await fixture.whenStable();
  }

  async function confirmSubmission() {
    query<HTMLButtonElement>(root, '[data-testid="confirm-submit"]').click();
    await settle();
    await fixture.whenStable();
  }

  it('greets the traveler by first name', () => {
    expect(query(root, '[data-testid="greeting"]').textContent).toContain('Welcome aboard, Jordan');
  });

  it('updates the arrival pass preview as valid details are entered', async () => {
    const pass = () => query(root, 'app-arrival-pass:not(.lg\\:hidden)');
    const text = (testId: string) => query(pass(), `[data-testid="${testId}"]`).textContent?.trim();

    // The default single guest is the only completed detail so far.
    expect(text('pass-altitude')).toBe('Alt 28,000 ft');
    expect(text('pass-flight')).toBe('– – – –');

    await fillValidForm({ arrivalDate: futureDate(12) });
    expect(text('pass-altitude')).toBe('Cleared to land');
    expect(text('pass-airline')).toBe('Delta Air Lines');
    expect(text('pass-flight')).toBe('DL1234');
    expect(text('pass-countdown')).toBe('Your vacation starts in 12 days');
    expect(pass().textContent).toContain('Afternoon arrival');
  });

  it('keeps invalid entries out of the arrival pass', async () => {
    await fillValidForm({ flightNumber: 'not a flight', arrivalDate: futureDate(-3) });
    const pass = query(root, 'app-arrival-pass:not(.lg\\:hidden)');
    expect(query(pass, '[data-testid="pass-flight"]').textContent?.trim()).toBe('– – – –');
    expect(query(pass, '[data-testid="pass-countdown"]').textContent?.trim()).toBe(
      'Choose your arrival date to start the countdown',
    );
    expect(query(pass, '[data-testid="pass-altitude"]').textContent?.trim()).toBe('Alt 14,000 ft');
  });

  it('shows inline errors and does not open the review for an empty form', async () => {
    await openReview();

    expect(query(root, '[data-testid="validation-summary"]').textContent).toContain(
      '4 highlighted fields',
    );
    for (const id of ['airline', 'flightNumber', 'arrivalDate', 'arrivalTime']) {
      expect(query(root, `#${id}-error`)).toBeTruthy();
      expect(query(root, `#${id}`).getAttribute('aria-describedby')).toContain(`${id}-error`);
    }
    expect(query<HTMLDialogElement>(root, 'app-review-dialog dialog').open).toBe(false);
    expect(submit).not.toHaveBeenCalled();
  });

  it.each([
    ['0', 'At least 1 guest is required.'],
    ['-2', 'At least 1 guest is required.'],
    ['1.5', 'Please enter a whole number of guests.'],
    ['21', 'Up to 20 guests can be added here.'],
  ])('rejects %s guests', async (guests, message) => {
    await fillValidForm({ numOfGuests: guests });
    await openReview();
    expect(query(root, '#numOfGuests-error').textContent).toContain(message);
    expect(submit).not.toHaveBeenCalled();
  });

  it('rejects past arrival dates', async () => {
    await fillValidForm({ arrivalDate: futureDate(-1) });
    await openReview();
    expect(query(root, '#arrivalDate-error').textContent).toContain('can’t be in the past');
  });

  it('reviews and submits the exact normalized payload, then shows confirmation', async () => {
    await fillValidForm({ comments: '  Two car seats, please. ' });
    await openReview();

    const dialog = query<HTMLDialogElement>(root, 'app-review-dialog dialog');
    expect(dialog.open).toBe(true);
    expect(dialog.textContent).toContain('Delta Air Lines · DL1234');
    expect(dialog.textContent).toContain('3 guests');

    await confirmSubmission();

    expect(submit).toHaveBeenCalledExactlyOnceWith({
      airline: 'Delta Air Lines',
      arrivalDate,
      arrivalTime: '14:30',
      flightNumber: 'DL1234',
      numOfGuests: 3,
      comments: 'Two car seats, please.',
    });
    expect(TestBed.inject(SubmissionStateService).confirmed()?.details.flightNumber).toBe('DL1234');
    expect(navigate).toHaveBeenCalledWith('/confirmation');
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
  });

  it('leaves comments out of the payload when none are entered', async () => {
    await fillValidForm();
    await openReview();
    await confirmSubmission();
    expect(submit.mock.calls[0][0]).not.toHaveProperty('comments');
  });

  it('ignores repeated confirm clicks while a submission is in flight', async () => {
    const pending = deferred<SubmissionResult>();
    submit.mockReturnValue(pending.promise);
    await fillValidForm();
    await openReview();

    const confirm = query<HTMLButtonElement>(root, '[data-testid="confirm-submit"]');
    confirm.click();
    await fixture.whenStable();
    expect(confirm.getAttribute('aria-busy')).toBe('true');
    expect(confirm.textContent).toContain('Submitting…');
    confirm.click();
    confirm.click();

    expect(submit).toHaveBeenCalledTimes(1);
    pending.resolve({ ok: true });
    await settle();
  });

  it('keeps every entered value after a failure and lets the traveler retry', async () => {
    submit.mockResolvedValueOnce({ ok: false, error: toSubmissionError({}) });
    submit.mockResolvedValueOnce({
      ok: false,
      error: {
        ...toSubmissionError({}),
        kind: 'unavailable',
        title: 'Our reservations system is busy',
        message: 'Try again.',
      },
    });
    await fillValidForm({ comments: 'Late arrival' });
    await openReview();
    await confirmSubmission();

    expect(query(root, '[data-testid="submission-error"]').textContent).toContain(
      'Something went wrong',
    );
    expect(query<HTMLDialogElement>(root, 'app-review-dialog dialog').open).toBe(false);
    expect(query<HTMLInputElement>(root, '#airline').value).toBe('Delta Air Lines');
    expect(query<HTMLInputElement>(root, '#flightNumber').value).toBe('DL1234');
    expect(query<HTMLInputElement>(root, '#arrivalDate').value).toBe(arrivalDate);
    expect(query<HTMLInputElement>(root, '#arrivalTime').value).toBe('14:30');
    expect(query<HTMLInputElement>(root, '#numOfGuests').value).toBe('3');
    expect(query<HTMLTextAreaElement>(root, '#comments').value).toBe('Late arrival');
    expect(navigate).not.toHaveBeenCalled();

    await openReview();
    await confirmSubmission();
    expect(submit).toHaveBeenCalledTimes(2);
    expect(query(root, '[data-testid="submission-error"]').textContent).toContain('busy');
  });

  it('tracks unsaved changes for the leave-page guard', async () => {
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(false);
    typeInto(query(root, '#flightNumber'), 'UA1');
    expect(fixture.componentInstance.hasUnsavedChanges()).toBe(true);
  });

  it('steps the guest count within bounds', async () => {
    const input = query<HTMLInputElement>(root, '#numOfGuests');
    const remove = query<HTMLButtonElement>(root, 'button[aria-label="Remove a guest"]');
    const add = query<HTMLButtonElement>(root, 'button[aria-label="Add a guest"]');
    expect(remove.disabled).toBe(true);

    add.click();
    add.click();
    await fixture.whenStable();
    expect(input.value).toBe('3');
    expect(remove.disabled).toBe(false);
  });

  it.each([
    ['', 'Add a guest', '1'],
    ['0', 'Add a guest', '1'],
    ['2.7', 'Remove a guest', '2'],
    ['99', 'Remove a guest', '20'],
  ])('snaps an invalid count of %j back into range', async (typed, buttonLabel, expected) => {
    typeInto(query(root, '#numOfGuests'), typed);
    await fixture.whenStable();
    const button = query<HTMLButtonElement>(root, `button[aria-label="${buttonLabel}"]`);
    expect(button.disabled).toBe(false);
    button.click();
    await fixture.whenStable();
    expect(query<HTMLInputElement>(root, '#numOfGuests').value).toBe(expected);
  });
});

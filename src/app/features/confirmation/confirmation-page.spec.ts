import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { buttonByText, query, settle } from '../../../testing/dom';
import { FakeAuthClient, TEST_USER } from '../../../testing/fake-auth-client';
import { AuthClient } from '../../core/auth/auth-client';
import type { FlightInfoPayload } from '../../core/models/flight-info.models';
import { SubmissionStateService } from '../../core/services/submission-state.service';
import { toIsoDate } from '../../shared/utilities/date-time';
import { ConfirmationPage } from './confirmation-page';

const details: FlightInfoPayload = {
  airline: 'JetBlue',
  arrivalDate: '2027-04-01',
  arrivalTime: '09:05',
  flightNumber: 'B6123',
  numOfGuests: 1,
};

describe('ConfirmationPage', () => {
  let client: FakeAuthClient;

  async function render(submitted: FlightInfoPayload) {
    sessionStorage.clear();
    client = new FakeAuthClient();
    client.emit(TEST_USER);
    TestBed.configureTestingModule({
      imports: [ConfirmationPage],
      providers: [provideRouter([]), { provide: AuthClient, useValue: client }],
    });
    TestBed.inject(SubmissionStateService).recordSuccess(submitted);
    const fixture: ComponentFixture<ConfirmationPage> = TestBed.createComponent(ConfirmationPage);
    await fixture.whenStable();
    return fixture;
  }

  it('counts down to the arrival date', async () => {
    const soon = new Date();
    soon.setDate(soon.getDate() + 9);
    const arrivalDate = toIsoDate(soon);
    const root: HTMLElement = (await render({ ...details, arrivalDate })).nativeElement;
    expect(query(root, '[data-testid="countdown"]').textContent?.trim()).toBe(
      'Your vacation starts in 9 days',
    );
  });

  it('downloads an .ics calendar file for the arrival', async () => {
    const root: HTMLElement = (await render(details)).nativeElement;
    let file: Blob | undefined;
    // jsdom does not implement object URLs, so provide minimal stand-ins.
    URL.createObjectURL = vi.fn((blob: Blob) => {
      file = blob;
      return 'blob:calendar';
    });
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      expect(this.download).toBe('arrival-B6123.ics');
      expect(this.href).toBe('blob:calendar');
    });

    buttonByText(root, /Add to calendar/).click();

    expect(click).toHaveBeenCalledTimes(1);
    expect(file?.type).toBe('text/calendar;charset=utf-8');
    const ics = await file!.text();
    expect(ics).toContain('DTSTART:20270401T090500');
    expect(ics).toContain('SUMMARY:Landing: JetBlue B6123');
    click.mockRestore();
  });

  it('confirms success personally and summarizes what was sent', async () => {
    const root: HTMLElement = (await render(details)).nativeElement;
    expect(query(root, 'h1').textContent).toContain('You’re all set, Jordan!');
    expect(root.textContent).toContain('Your flight details have been successfully received.');

    const summary = query(root, '[data-testid="arrival-summary"]').textContent ?? '';
    expect(summary).toContain('JetBlue · B6123');
    expect(summary).toContain('Thursday, April 1, 2027');
    expect(summary).toContain('9:05 AM');
    expect(summary).toContain('1 guest');
    expect(summary).not.toContain('Comments');
    expect(summary).toContain('not a boarding pass');
  });

  it('shows comments only when they were provided', async () => {
    const root: HTMLElement = (await render({ ...details, comments: 'Arriving with a stroller.' }))
      .nativeElement;
    expect(query(root, '[data-testid="arrival-summary"]').textContent).toContain(
      'Arriving with a stroller.',
    );
  });

  it('makes clear nothing else is required', async () => {
    const root: HTMLElement = (await render(details)).nativeElement;
    expect(query(root, '[data-testid="complete-notice"]').textContent).toContain(
      'Nothing else is needed from you.',
    );
  });

  it('signs out, clears the submission and returns to login when finished', async () => {
    const fixture = await render(details);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    buttonByText(fixture.nativeElement, /Finish and sign out/).click();
    await settle();

    expect(TestBed.inject(SubmissionStateService).confirmed()).toBeNull();
    expect(navigate).toHaveBeenCalledWith('/login');
  });
});

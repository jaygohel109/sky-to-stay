import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import {
  LucideCalendarPlus,
  LucideCircleCheck,
  LucideLogOut,
  LucidePalmtree,
  LucidePlane,
} from '@lucide/angular';

import { AuthService } from '../../core/auth/auth.service';
import { MONSTER_SUPPORT_PHONE } from '../../core/models/company';
import { SessionService } from '../../core/services/session.service';
import { SubmissionStateService } from '../../core/services/submission-state.service';
import { FlightSummary } from '../../shared/components/flight-summary/flight-summary';
import { ProgressSteps } from '../../shared/components/progress-steps/progress-steps';
import { SiteHeader } from '../../shared/components/site-header/site-header';
import { ROLLOUT_END, SkyScene } from '../../shared/components/sky-scene/sky-scene';
import { arrivalCalendarEvent } from '../../shared/utilities/calendar';
import { countdownLabel, daysUntil } from '../../shared/utilities/date-time';
import { hourFromTime } from '../../shared/utilities/sky';

@Component({
  selector: 'app-confirmation-page',
  imports: [
    DatePipe,
    SiteHeader,
    ProgressSteps,
    FlightSummary,
    SkyScene,
    LucideCalendarPlus,
    LucideCircleCheck,
    LucideLogOut,
    LucidePalmtree,
    LucidePlane,
  ],
  templateUrl: './confirmation-page.html',
  styleUrl: './confirmation-page.css',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmationPage {
  private readonly session = inject(SessionService);
  protected readonly auth = inject(AuthService);
  /**
   * Snapshot taken on entry (the route guard guarantees it exists), so the summary stays on
   * screen while sign-out clears the in-memory state.
   */
  protected readonly submission = inject(SubmissionStateService).confirmed();
  protected readonly signingOut = signal(false);
  protected readonly supportPhone = MONSTER_SUPPORT_PHONE;
  protected readonly landedProgress = ROLLOUT_END;

  protected readonly arrivalHour = this.submission
    ? hourFromTime(this.submission.details.arrivalTime)
    : null;

  protected readonly countdown = (() => {
    const days = this.submission
      ? daysUntil(this.submission.details.arrivalDate, new Date())
      : null;
    return days === null ? null : countdownLabel(days);
  })();

  /** Downloads an .ics file so travelers can add the arrival to their own calendar. */
  protected addToCalendar(): void {
    if (!this.submission) return;
    const { details } = this.submission;
    const file = new Blob([arrivalCalendarEvent(details)], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = `arrival-${details.flightNumber}.ics`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
  }

  protected async finish(): Promise<void> {
    if (this.signingOut()) return;
    this.signingOut.set(true);
    try {
      await this.session.signOut();
    } finally {
      this.signingOut.set(false);
    }
  }
}

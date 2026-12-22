import { DatePipe } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import {
  LucideArrowRight,
  LucideCircleAlert,
  LucideInfo,
  LucideMinus,
  LucidePlus,
} from '@lucide/angular';

import { AuthService } from '../../core/auth/auth.service';
import {
  UNSAVED_CHANGES_MESSAGE,
  type HasUnsavedChanges,
} from '../../core/guards/unsaved-changes.guard';
import {
  FLIGHT_INFO_LIMITS,
  type FlightInfoPayload,
  type SubmissionError,
} from '../../core/models/flight-info.models';
import { FlightInfoService } from '../../core/services/flight-info.service';
import { SessionService } from '../../core/services/session.service';
import { SubmissionStateService } from '../../core/services/submission-state.service';
import { ProgressSteps } from '../../shared/components/progress-steps/progress-steps';
import { SiteHeader } from '../../shared/components/site-header/site-header';
import { addYears, toIsoDate } from '../../shared/utilities/date-time';
import { normalizeFlightNumber, toFlightInfoPayload } from '../../shared/utilities/flight-payload';
import {
  airlineValidator,
  arrivalDateValidator,
  arrivalTimeValidator,
  flightNumberValidator,
  guestCountValidator,
  requiredText,
} from '../../shared/validators/flight-validators';
import { ArrivalPicker } from './arrival-picker';
import { AirlineCombobox } from './airline-combobox/airline-combobox';
import { ArrivalPass, type ArrivalPreview } from './arrival-pass/arrival-pass';
import { ReviewDialog } from './review-dialog/review-dialog';

type FieldName =
  'airline' | 'flightNumber' | 'arrivalDate' | 'arrivalTime' | 'numOfGuests' | 'comments';

const ERROR_MESSAGES: Record<FieldName, Record<string, string>> = {
  airline: {
    required: 'Please enter your airline.',
    airlineTooShort: 'Please enter the full airline name.',
    airlineTooLong: `Please shorten the airline name to ${FLIGHT_INFO_LIMITS.airlineMaxLength} characters or fewer.`,
  },
  flightNumber: {
    required: 'Please enter your flight number.',
    flightNumber: 'Please enter a flight number like DL1234 or 1234.',
  },
  arrivalDate: {
    required: 'Please choose your arrival date.',
    invalidDate: 'Please enter a valid date.',
    pastDate: 'Your arrival date can’t be in the past.',
    tooFarAhead: `Please choose a date within the next ${FLIGHT_INFO_LIMITS.maxYearsAhead} years.`,
  },
  arrivalTime: {
    required: 'Please enter your arrival time.',
    invalidTime: 'Please enter a valid time.',
  },
  numOfGuests: {
    required: 'Please enter the number of guests.',
    wholeNumber: 'Please enter a whole number of guests.',
    minGuests: 'At least 1 guest is required.',
    maxGuests: `Up to ${FLIGHT_INFO_LIMITS.guestsMax} guests can be added here. For larger groups, please contact your vacation representative.`,
  },
  comments: {
    maxlength: `Comments can be up to ${FLIGHT_INFO_LIMITS.commentsMaxLength} characters.`,
  },
};

@Component({
  selector: 'app-flight-details-page',
  imports: [
    ReactiveFormsModule,
    DatePipe,
    SiteHeader,
    ProgressSteps,
    AirlineCombobox,
    ArrivalPicker,
    ArrivalPass,
    ReviewDialog,
    LucideArrowRight,
    LucideCircleAlert,
    LucideInfo,
    LucideMinus,
    LucidePlus,
  ],
  templateUrl: './flight-details-page.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(window:beforeunload)': 'onBeforeUnload($event)' },
})
export class FlightDetailsPage implements HasUnsavedChanges {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly flightInfo = inject(FlightInfoService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  protected readonly submissions = inject(SubmissionStateService);
  private readonly auth = inject(AuthService);
  private readonly ownerUid = this.auth.user()?.uid;

  protected readonly limits = FLIGHT_INFO_LIMITS;
  protected readonly minDate = toIsoDate(new Date());
  protected readonly maxDate = addYears(this.minDate, FLIGHT_INFO_LIMITS.maxYearsAhead);
  protected readonly greeting = computed(() => {
    const name = this.auth.firstName();
    return name ? `Welcome aboard, ${name}` : 'Welcome aboard';
  });

  protected readonly form = this.fb.group({
    airline: ['', [requiredText, airlineValidator]],
    flightNumber: ['', [requiredText, flightNumberValidator]],
    arrivalDate: ['', [Validators.required, arrivalDateValidator()]],
    arrivalTime: ['', [Validators.required, arrivalTimeValidator]],
    numOfGuests: this.fb.control<number | null>(1, [guestCountValidator]),
    comments: ['', [Validators.maxLength(FLIGHT_INFO_LIMITS.commentsMaxLength)]],
  });

  /** Emits on every value, status or touch change so the preview can follow the form. */
  private readonly formEvents = toSignal(this.form.events, { initialValue: null });
  private readonly previewFields = [
    'airline',
    'flightNumber',
    'arrivalDate',
    'arrivalTime',
    'numOfGuests',
  ] as const;

  /** Valid entries only, so the arrival pass never shows half-typed or invalid details. */
  protected readonly preview = computed<ArrivalPreview>(() => {
    this.formEvents();
    const { airline, flightNumber, arrivalDate, arrivalTime, numOfGuests } = this.form.controls;
    return {
      airline: airline.valid ? airline.value.trim() : '',
      flightNumber: flightNumber.valid ? normalizeFlightNumber(flightNumber.value) : '',
      arrivalDate: arrivalDate.valid ? arrivalDate.value : '',
      arrivalTime: arrivalTime.valid ? arrivalTime.value : '',
      guests: numOfGuests.valid ? numOfGuests.value : null,
      completed: this.previewFields.filter((name) => this.form.controls[name].valid).length,
      total: this.previewFields.length,
    };
  });

  protected readonly submitAttempted = signal(false);
  /** Payload awaiting confirmation in the review dialog; null when the dialog is closed. */
  protected readonly reviewing = signal<FlightInfoPayload | null>(null);
  protected readonly submitting = signal(false);
  protected readonly submissionError = signal<SubmissionError | null>(null);

  private leaveConfirmed = false;

  private ownsSession(): boolean {
    return this.auth.isAuthenticated() && this.auth.user()?.uid === this.ownerUid;
  }

  hasUnsavedChanges(): boolean {
    // A sign-out or account change in another tab cannot be canceled here.
    return this.ownsSession() && !this.leaveConfirmed && this.form.dirty;
  }

  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges()) {
      event.preventDefault();
    }
  }

  protected showError(name: FieldName): boolean {
    const control = this.form.controls[name];
    return control.invalid && (control.touched || this.submitAttempted());
  }

  protected errorMessage(name: FieldName): string {
    const errors = this.form.controls[name].errors ?? {};
    const key = Object.keys(ERROR_MESSAGES[name]).find((errorKey) => errorKey in errors);
    return key ? ERROR_MESSAGES[name][key] : 'Please check this field.';
  }

  /** Space-separated ids for aria-describedby: the hint (if any) plus the error when shown. */
  protected describedBy(name: FieldName, hasHint = true): string | null {
    const ids = [hasHint ? `${name}-hint` : null, this.showError(name) ? `${name}-error` : null];
    return ids.filter(Boolean).join(' ') || null;
  }

  protected invalidFieldCount(): number {
    return Object.values(this.form.controls).filter((control) => control.invalid).length;
  }

  protected normalizeFlightNumberInput(): void {
    const control = this.form.controls.flightNumber;
    const normalized = normalizeFlightNumber(control.value);
    if (normalized !== control.value) {
      control.setValue(normalized);
    }
  }

  /** Steps the guest count; an empty or invalid entry snaps back to the nearest valid count. */
  protected adjustGuests(delta: 1 | -1): void {
    const control = this.form.controls.numOfGuests;
    const { guestsMin, guestsMax } = this.limits;
    const current = this.validGuestCount();
    const next =
      current === null
        ? Math.min(guestsMax, Math.max(guestsMin, Math.trunc(Number(control.value) || 0)))
        : Math.min(guestsMax, Math.max(guestsMin, current + delta));
    control.setValue(next);
    control.markAsDirty();
    control.markAsTouched();
  }

  protected canRemoveGuest(): boolean {
    const current = this.validGuestCount();
    return current === null || current > this.limits.guestsMin;
  }

  protected canAddGuest(): boolean {
    const current = this.validGuestCount();
    return current === null || current < this.limits.guestsMax;
  }

  private validGuestCount(): number | null {
    const value = this.form.controls.numOfGuests.value;
    return value !== null &&
      Number.isInteger(value) &&
      value >= this.limits.guestsMin &&
      value <= this.limits.guestsMax
      ? value
      : null;
  }

  protected review(): void {
    this.submitAttempted.set(true);
    this.normalizeFlightNumberInput();
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.focusAfterRender('[aria-invalid="true"]');
      return;
    }
    this.reviewing.set(toFlightInfoPayload(this.form.getRawValue()));
  }

  protected closeReview(): void {
    if (!this.submitting()) {
      this.reviewing.set(null);
    }
  }

  protected async submit(): Promise<void> {
    const payload = this.reviewing();
    // Guard against double clicks and repeated key presses while a request is in flight.
    if (!payload || this.submitting() || !this.ownsSession()) return;

    this.submitting.set(true);
    this.submissionError.set(null);
    const result = await this.flightInfo.submit(payload);
    this.submitting.set(false);
    if (!this.ownsSession()) return;

    if (result.ok) {
      this.submissions.recordSuccess(payload);
      this.leaveConfirmed = true;
      await this.router.navigateByUrl('/confirmation');
      return;
    }

    // Keep every entered value so the traveler can correct or simply retry.
    this.reviewing.set(null);
    this.submissionError.set(result.error);
    this.focusAfterRender('#submission-error');
  }

  protected async signOut(): Promise<void> {
    if (this.hasUnsavedChanges() && !window.confirm(UNSAVED_CHANGES_MESSAGE)) return;
    this.leaveConfirmed = true;
    await this.session.signOut();
  }

  private focusAfterRender(selector: string): void {
    afterNextRender(() => this.host.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}

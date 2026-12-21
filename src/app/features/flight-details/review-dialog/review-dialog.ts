import {
  ChangeDetectionStrategy,
  Component,
  effect,
  ElementRef,
  input,
  output,
  viewChild,
} from '@angular/core';
import { LucideLoaderCircle, LucidePencil, LucideSend } from '@lucide/angular';

import type { FlightInfoPayload } from '../../../core/models/flight-info.models';
import { FlightSummary } from '../../../shared/components/flight-summary/flight-summary';

/**
 * Final check before submission. Uses the native modal <dialog>, which provides focus
 * containment, Escape handling and an inert background. While a submission is in flight the
 * dialog cannot be dismissed and repeated clicks are ignored.
 */
@Component({
  selector: 'app-review-dialog',
  imports: [FlightSummary, LucideLoaderCircle, LucidePencil, LucideSend],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog
      #dialog
      class="m-auto w-[calc(100%-2rem)] max-w-xl rounded-3xl bg-white p-0 text-ink shadow-lift backdrop:bg-forest-950/55 backdrop:backdrop-blur-[2px]"
      aria-labelledby="review-title"
      aria-describedby="review-description"
      (cancel)="onCancel($event)"
    >
      @if (details(); as flight) {
        <div class="animate-rise p-6 sm:p-8">
          <h2 id="review-title" class="font-display text-2xl font-extrabold tracking-tight">
            Review your arrival details
          </h2>
          <p id="review-description" class="mt-2 text-ink-soft">
            Please make sure everything matches your itinerary before submitting.
          </p>

          <div class="mt-6 rounded-2xl border border-sand-200 bg-sand-50 p-5">
            <app-flight-summary [details]="flight" />
          </div>

          <div class="mt-8 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
            <button
              type="button"
              class="btn-secondary"
              [attr.aria-disabled]="submitting()"
              (click)="dismiss()"
            >
              <svg lucidePencil [size]="18" aria-hidden="true"></svg>
              Edit details
            </button>
            <button
              type="button"
              class="btn-primary"
              data-testid="confirm-submit"
              [class.opacity-75]="submitting()"
              [attr.aria-disabled]="submitting()"
              [attr.aria-busy]="submitting()"
              (click)="confirm()"
            >
              @if (submitting()) {
                <svg lucideLoaderCircle [size]="20" class="animate-spin" aria-hidden="true"></svg>
                Submitting…
              } @else {
                <svg lucideSend [size]="18" aria-hidden="true"></svg>
                Submit flight details
              }
            </button>
          </div>
          <p class="sr-only" aria-live="polite">
            {{ submitting() ? 'Submitting your flight details.' : '' }}
          </p>
        </div>
      }
    </dialog>
  `,
})
export class ReviewDialog {
  /** Opens the dialog when set; closes it when null. */
  readonly details = input<FlightInfoPayload | null>(null);
  readonly submitting = input(false);
  readonly confirmed = output();
  readonly dismissed = output();

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    effect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.details() && !dialog.open) {
        dialog.showModal();
      } else if (!this.details() && dialog.open) {
        dialog.close();
      }
    });
  }

  protected confirm(): void {
    if (!this.submitting()) this.confirmed.emit();
  }

  protected dismiss(): void {
    if (!this.submitting()) this.dismissed.emit();
  }

  protected onCancel(event: Event): void {
    // Escape is handled here so the parent stays the single source of truth for open state.
    event.preventDefault();
    this.dismiss();
  }
}

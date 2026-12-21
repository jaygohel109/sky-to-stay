import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import {
  LucideCalendarDays,
  LucideClock,
  LucideMessageSquareText,
  LucidePlaneLanding,
  LucideUsers,
} from '@lucide/angular';

import type { FlightInfoPayload } from '../../../core/models/flight-info.models';
import { formatArrivalDate, formatArrivalTime } from '../../utilities/date-time';

/** Read-only description list of submitted (or about-to-be-submitted) flight details. */
@Component({
  selector: 'app-flight-summary',
  imports: [
    LucideCalendarDays,
    LucideClock,
    LucideMessageSquareText,
    LucidePlaneLanding,
    LucideUsers,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dl class="grid gap-x-6 gap-y-5 sm:grid-cols-2">
      <div class="relative pl-8">
        <dt class="text-xs font-semibold tracking-wider text-ink-muted uppercase">
          <svg
            lucidePlaneLanding
            [size]="20"
            class="absolute top-0 left-0 text-monster-600"
            aria-hidden="true"
          ></svg>
          Flight
        </dt>
        <dd class="mt-1 font-semibold">
          {{ details().airline }}
          <span class="whitespace-nowrap">· {{ details().flightNumber }}</span>
        </dd>
      </div>
      <div class="relative pl-8">
        <dt class="text-xs font-semibold tracking-wider text-ink-muted uppercase">
          <svg
            lucideUsers
            [size]="20"
            class="absolute top-0 left-0 text-monster-600"
            aria-hidden="true"
          ></svg>
          Guests
        </dt>
        <dd class="mt-1 font-semibold">{{ guestsLabel() }}</dd>
      </div>
      <div class="relative pl-8">
        <dt class="text-xs font-semibold tracking-wider text-ink-muted uppercase">
          <svg
            lucideCalendarDays
            [size]="20"
            class="absolute top-0 left-0 text-monster-600"
            aria-hidden="true"
          ></svg>
          Arrival date
        </dt>
        <dd class="mt-1 font-semibold">{{ arrivalDate() }}</dd>
      </div>
      <div class="relative pl-8">
        <dt class="text-xs font-semibold tracking-wider text-ink-muted uppercase">
          <svg
            lucideClock
            [size]="20"
            class="absolute top-0 left-0 text-monster-600"
            aria-hidden="true"
          ></svg>
          Arrival time
        </dt>
        <dd class="mt-1 font-semibold">
          {{ arrivalTime() }} <span class="font-normal text-ink-muted">local time</span>
        </dd>
      </div>
      @if (details().comments; as comments) {
        <div class="relative min-w-0 pl-8 sm:col-span-2">
          <dt class="text-xs font-semibold tracking-wider text-ink-muted uppercase">
            <svg
              lucideMessageSquareText
              [size]="20"
              class="absolute top-0 left-0 text-monster-600"
              aria-hidden="true"
            ></svg>
            Comments
          </dt>
          <dd class="mt-1 break-words whitespace-pre-line">{{ comments }}</dd>
        </div>
      }
    </dl>
  `,
})
export class FlightSummary {
  readonly details = input.required<FlightInfoPayload>();

  protected readonly arrivalDate = computed(() => formatArrivalDate(this.details().arrivalDate));
  protected readonly arrivalTime = computed(() => formatArrivalTime(this.details().arrivalTime));
  protected readonly guestsLabel = computed(() => {
    const count = this.details().numOfGuests;
    return `${count} ${count === 1 ? 'guest' : 'guests'}`;
  });
}

import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LucidePalmtree } from '@lucide/angular';

import { BrandMark } from '../../../shared/components/brand/brand-mark';
import { SkyScene } from '../../../shared/components/sky-scene/sky-scene';
import {
  countdownLabel,
  daysUntil,
  formatArrivalTime,
  formatShortDate,
} from '../../../shared/utilities/date-time';
import { DEFAULT_SKY_HOUR, hourFromTime, skyAt } from '../../../shared/utilities/sky';

/** What the traveler has entered so far; invalid or empty values are passed as ''/null. */
export interface ArrivalPreview {
  airline: string;
  flightNumber: string;
  arrivalDate: string;
  arrivalTime: string;
  guests: number | null;
  /** Required details completed so far, out of {@link ArrivalPreview.total}. */
  completed: number;
  total: number;
}

const FEET_PER_STEP = 7_000;

/**
 * Live preview of the arrival as the form is filled in: the sky matches the arrival time and the
 * plane descends with each completed detail. Decorative, so hidden from assistive technology;
 * the same details are announced through the form and the review dialog.
 */
@Component({
  selector: 'app-arrival-pass',
  imports: [SkyScene, BrandMark, LucidePalmtree],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', class: 'block' },
  template: `
    <div class="overflow-hidden rounded-3xl bg-white shadow-lift ring-1 ring-line/70">
      <div class="relative" [class.h-48]="!compact()" [class.h-32]="compact()">
        <app-sky-scene class="absolute inset-0" [hour]="hour()" [progress]="progress()" />
        <span
          class="absolute top-3 left-3 rounded-full bg-forest-950/75 px-3 py-1 text-[0.65rem] font-bold tracking-[0.16em] text-white uppercase tabular-nums"
          data-testid="pass-altitude"
          >{{ altitude() }}</span
        >
        <span
          class="absolute top-3 right-3 rounded-full bg-white/90 px-3 py-1 text-[0.65rem] font-bold tracking-[0.16em] text-forest-900 uppercase"
          >{{ sky().label }}</span
        >
      </div>

      @if (compact()) {
        <p class="flex items-center gap-2 bg-sun-100 px-4 py-2.5 text-sm font-bold text-forest-900">
          <svg lucidePalmtree [size]="18" class="shrink-0 text-monster-600"></svg>
          {{ countdown() }}
        </p>
      } @else {
        <div class="px-6 pt-5 pb-6">
          <p class="eyebrow">Arrival pass · Preview</p>
          <p class="mt-3 truncate text-sm font-bold text-ink-soft" data-testid="pass-airline">
            {{ preview().airline || 'Your airline' }}
          </p>
          <p
            class="font-display text-3xl font-extrabold tracking-tight tabular-nums"
            [class.text-ink]="preview().flightNumber"
            [class.text-ink-muted]="!preview().flightNumber"
            data-testid="pass-flight"
          >
            {{ preview().flightNumber || '– – – –' }}
          </p>

          <dl class="mt-5 grid grid-cols-3 gap-3 border-t border-line/80 pt-4">
            <div>
              <dt class="text-[0.65rem] font-bold tracking-[0.16em] text-ink-muted uppercase">
                Arrives
              </dt>
              <dd class="mt-1 font-bold whitespace-nowrap">{{ dateLabel() }}</dd>
            </div>
            <div>
              <dt class="text-[0.65rem] font-bold tracking-[0.16em] text-ink-muted uppercase">
                Local time
              </dt>
              <dd class="mt-1 font-bold whitespace-nowrap">{{ timeLabel() }}</dd>
            </div>
            <div>
              <dt class="text-[0.65rem] font-bold tracking-[0.16em] text-ink-muted uppercase">
                Guests
              </dt>
              <dd class="mt-1 font-bold">{{ preview().guests ?? '–' }}</dd>
            </div>
          </dl>

          <p class="mt-4 text-sm text-ink-muted italic">{{ sky().caption }}</p>

          <p
            class="mt-4 flex items-center gap-3 rounded-2xl bg-sun-100 px-4 py-3 text-sm font-bold text-forest-900"
            data-testid="pass-countdown"
          >
            <svg lucidePalmtree [size]="20" class="shrink-0 text-monster-600"></svg>
            {{ countdown() }}
          </p>
        </div>

        <div class="border-t-2 border-dashed border-sand-200"></div>
        <div class="flex items-center gap-3 bg-sand-50 px-6 py-3.5">
          <app-brand-mark [size]="26" />
          <span class="text-[0.65rem] font-bold tracking-[0.2em] text-ink-muted uppercase">
            Sky to Stay · From runway to resort
          </span>
        </div>
      }
    </div>
  `,
})
export class ArrivalPass {
  readonly preview = input.required<ArrivalPreview>();
  /** Sky banner and countdown only, for small screens above the form. */
  readonly compact = input(false);

  protected readonly hour = computed(() => hourFromTime(this.preview().arrivalTime));
  protected readonly sky = computed(() => skyAt(this.hour() ?? DEFAULT_SKY_HOUR));
  protected readonly progress = computed(() => this.preview().completed / this.preview().total);

  protected readonly altitude = computed(() => {
    const { completed, total } = this.preview();
    const remaining = total - completed;
    return remaining === 0
      ? 'Cleared to land'
      : `Alt ${(remaining * FEET_PER_STEP).toLocaleString('en-US')} ft`;
  });

  protected readonly dateLabel = computed(() => {
    const date = this.preview().arrivalDate;
    return date ? formatShortDate(date) : '–';
  });

  protected readonly timeLabel = computed(() => {
    const time = this.preview().arrivalTime;
    return time ? formatArrivalTime(time) : '–';
  });

  protected readonly countdown = computed(() => {
    const days = daysUntil(this.preview().arrivalDate, new Date());
    return days === null ? 'Choose your arrival date to start the countdown' : countdownLabel(days);
  });
}

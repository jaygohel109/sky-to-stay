import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { BrandMark } from './brand-mark';

/** Brand mark with the "Sky to Stay" wordmark, for light or dark backgrounds. */
@Component({
  selector: 'app-brand-lockup',
  imports: [BrandMark],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'inline-flex items-center gap-3' },
  template: `
    <app-brand-mark [size]="markSize()" />
    <span class="leading-tight">
      <span
        class="block font-display text-xl font-extrabold tracking-tight"
        [class.text-white]="tone() === 'light'"
        [class.text-ink]="tone() === 'dark'"
        >Sky to Stay</span
      >
      @if (showCompany()) {
        <span
          class="mt-0.5 block text-[0.65rem] font-bold tracking-[0.2em] uppercase"
          [class.text-white/85]="tone() === 'light'"
          [class.text-monster-600]="tone() === 'dark'"
          >by Monster Reservations Group</span
        >
      }
    </span>
  `,
})
export class BrandLockup {
  readonly tone = input<'light' | 'dark'>('dark');
  readonly markSize = input(40);
  readonly showCompany = input(false);
}

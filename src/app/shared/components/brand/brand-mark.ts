import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Original Sky to Stay mark: a plane climbing over a sun setting into the ocean horizon. */
@Component({
  selector: 'app-brand-mark',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-block shrink-0',
    '[style.width.px]': 'size()',
    '[style.height.px]': 'size()',
  },
  template: `
    <svg viewBox="0 0 48 48" class="block h-full w-full" aria-hidden="true" focusable="false">
      <rect width="48" height="48" rx="12" fill="#2A6226" />
      <path d="M13 31a11 11 0 0 1 22 0Z" fill="#F9C54B" />
      <path d="M8.5 31h31" stroke="#9FE0EA" stroke-width="2.4" stroke-linecap="round" />
      <path
        d="M12 36.2c2-1.4 4-1.4 6 0s4 1.4 6 0 4-1.4 6 0 4 1.4 6 0"
        fill="none"
        stroke="#9FE0EA"
        stroke-width="2.2"
        stroke-linecap="round"
      />
      <path
        d="M17 41c1.6-1.1 3.4-1.1 5 0s3.4 1.1 5 0 3.4-1.1 5 0"
        fill="none"
        stroke="#9FE0EA"
        stroke-opacity=".55"
        stroke-width="2"
        stroke-linecap="round"
      />
      <path
        transform="translate(29.5 14.5) rotate(-22)"
        fill="#FFFFFF"
        d="M8 0c0-.8-1-1.3-2.5-1.3H1.5L-3-7.5h-2.2l2.7 6.2H-6L-7.8-4h-1.6l1 3.4v1.2l-1 3.4h1.6L-6 1.3h3.5l-2.7 6.2H-3l4.5-6.2h4C7 1.3 8 .8 8 0Z"
      />
    </svg>
  `,
})
export class BrandMark {
  readonly size = input(40);
}

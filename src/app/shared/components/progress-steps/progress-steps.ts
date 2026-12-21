import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { LucideCheck } from '@lucide/angular';

const STEP_LABELS = ['Sign in', 'Flight details', 'All set'] as const;

type StepStatus = 'complete' | 'current' | 'upcoming';

const MARKER_CLASSES: Record<StepStatus, string> = {
  complete: 'bg-monster-700 text-white',
  current: 'bg-monster-600 text-white ring-4 ring-monster-100',
  upcoming: 'bg-white text-ink-muted ring-1 ring-line',
};

/** Three-step journey indicator. Completed steps show a check; the active step is announced. */
@Component({
  selector: 'app-progress-steps',
  imports: [LucideCheck],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav aria-label="Progress">
      <ol class="flex flex-wrap items-center gap-2 sm:gap-3">
        @for (step of steps(); track step.label; let last = $last) {
          <li
            class="flex items-center gap-2 sm:gap-3"
            [attr.aria-current]="step.isCurrent ? 'step' : null"
          >
            <span
              class="grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-bold"
              [class]="markerClasses[step.status]"
              aria-hidden="true"
            >
              @if (step.status === 'complete') {
                <svg lucideCheck [size]="15" [strokeWidth]="3"></svg>
              } @else {
                {{ step.number }}
              }
            </span>
            <span
              class="text-sm font-semibold"
              [class]="
                step.isCurrent
                  ? 'text-ink'
                  : 'sr-only sm:not-sr-only ' +
                    (step.status === 'complete' ? 'text-ink' : 'text-ink-muted')
              "
            >
              {{ step.label }}
              <span class="sr-only">{{ step.status === 'complete' ? '(completed)' : '' }}</span>
            </span>
            @if (!last) {
              <span class="h-px w-5 bg-line sm:w-10" aria-hidden="true"></span>
            }
          </li>
        }
      </ol>
    </nav>
  `,
})
export class ProgressSteps {
  /** 1-based index of the current step. */
  readonly current = input.required<1 | 2 | 3>();
  /** Marks the current (final) step as completed too. */
  readonly completeAll = input(false);

  protected readonly markerClasses = MARKER_CLASSES;

  protected readonly steps = computed(() =>
    STEP_LABELS.map((label, index) => {
      const number = index + 1;
      const isCurrent = number === this.current();
      const status: StepStatus =
        number < this.current() || (isCurrent && this.completeAll())
          ? 'complete'
          : isCurrent
            ? 'current'
            : 'upcoming';
      return { label, number, isCurrent, status };
    }),
  );
}

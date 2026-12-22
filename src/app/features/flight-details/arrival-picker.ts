import { DatePipe } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  inject,
  Injector,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { FormControl } from '@angular/forms';
import {
  LucideCalendarDays,
  LucideClock,
  LucideChevronLeft,
  LucideChevronRight,
  LucideChevronUp,
  LucideChevronDown,
} from '@lucide/angular';
import { normalizeTime, parseIsoDate, toIsoDate } from '../../shared/utilities/date-time';

@Component({
  selector: 'app-arrival-picker',
  imports: [
    DatePipe,
    LucideCalendarDays,
    LucideClock,
    LucideChevronLeft,
    LucideChevronRight,
    LucideChevronUp,
    LucideChevronDown,
  ],
  templateUrl: './arrival-picker.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    @reference "../../../styles.css";
    .pick {
      @apply grid min-h-11 min-w-0 place-items-center rounded-xl font-bold text-ink-soft transition-colors enabled:hover:bg-sand-100 disabled:cursor-default disabled:text-ink-muted/45;
    }
    .pick[aria-current='date'] {
      @apply ring-1 ring-monster-600 ring-inset;
    }
    .pick[aria-pressed='true'] {
      @apply bg-monster-600 text-white enabled:hover:bg-monster-700;
    }
  `,
})
export class ArrivalPicker {
  readonly kind = input.required<'date' | 'time'>();
  readonly control = input.required<FormControl<string>>();
  readonly min = input('');
  readonly max = input('');
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly injector = inject(Injector);
  protected readonly cursor = signal(new Date());
  protected readonly iso = toIsoDate;
  protected readonly days = computed(() => {
    const year = this.cursor().getFullYear(),
      month = this.cursor().getMonth();
    return Array.from(
      { length: new Date(year, month + 1, 0).getDate() },
      (_, i) => new Date(year, month, i + 1),
    );
  });
  protected readonly units = ['hour', 'minute'] as const;
  protected readonly hour = signal('12');
  protected readonly minute = signal('00');
  protected readonly pm = signal(false);
  protected readonly validTime = computed(
    () => /^(0?[1-9]|1[0-2])$/.test(this.hour()) && /^[0-5]?\d$/.test(this.minute()),
  );

  open() {
    const value = this.control().value;
    if (this.kind() === 'date') {
      const start = parseIsoDate(value);
      this.cursor.set(
        start && this.allowed(start) ? start : (parseIsoDate(this.min()) ?? new Date()),
      );
    } else {
      const [hour, minute] = (normalizeTime(value) ?? '12:00').split(':');
      this.hour.set(String(+hour % 12 || 12).padStart(2, '0'));
      this.minute.set(minute);
      this.pm.set(+hour >= 12);
    }
    afterNextRender(
      () => {
        const modal = this.dialog().nativeElement;
        if (!modal.open) modal.showModal();
        modal.querySelector<HTMLElement>('[data-start]')?.focus();
      },
      { injector: this.injector },
    );
  }

  protected allowed(date: Date) {
    return this.iso(date) >= this.min() && this.iso(date) <= this.max();
  }

  protected adjacent(offset: number) {
    const d = this.cursor();
    const first = new Date(d.getFullYear(), d.getMonth() + offset, 1);
    const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
    const next = new Date(
      first.getFullYear(),
      first.getMonth(),
      Math.min(d.getDate(), last.getDate()),
    );
    if (this.iso(next) < this.min() && this.iso(last) >= this.min())
      return parseIsoDate(this.min())!;
    if (this.iso(next) > this.max() && this.iso(first) <= this.max())
      return parseIsoDate(this.max())!;
    return next;
  }

  protected move(event: KeyboardEvent) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.choose(this.iso(this.cursor()));
      return;
    }
    const offsets: Record<string, number> = {
      ArrowLeft: -1,
      ArrowRight: 1,
      ArrowDown: 7,
      ArrowUp: -7,
    };
    const offset = offsets[event.key];
    if (!offset) return;
    event.preventDefault();
    const next = new Date(this.cursor());
    next.setDate(next.getDate() + offset);
    if (!this.allowed(next)) return;
    this.cursor.set(next);
    afterNextRender(
      () => this.dialog().nativeElement.querySelector<HTMLElement>('[data-start]')?.focus(),
      { injector: this.injector },
    );
  }

  protected step(unit: 'hour' | 'minute', delta: number) {
    const hour = unit === 'hour';
    const range = hour ? 12 : 60;
    const value = ((Number(this[unit]()) || 0) + delta + range) % range;
    this[unit].set(String(hour && !value ? 12 : value).padStart(2, '0'));
  }

  protected applyTime() {
    if (!this.validTime()) return;
    const hours = (Number(this.hour()) % 12) + (this.pm() ? 12 : 0);
    this.choose(String(hours).padStart(2, '0') + ':' + this.minute().padStart(2, '0'));
  }

  protected choose(value: string) {
    const control = this.control();
    control.setValue(value);
    control.markAsDirty();
    control.markAsTouched();
    this.dialog().nativeElement.close();
  }
}

import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  ElementRef,
  forwardRef,
  inject,
  Injector,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { NG_VALUE_ACCESSOR, type ControlValueAccessor } from '@angular/forms';
import { LucideChevronDown } from '@lucide/angular';

import { canonicalAirlineName, searchAirlines, type Airline } from '../airlines';

/**
 * Airline autocomplete following the WAI-ARIA 1.2 "combobox with list autocomplete" pattern.
 * Focus stays in the text input; arrow keys move a virtual cursor (aria-activedescendant)
 * through suggestions. Any typed text is accepted, so unlisted airlines can be entered manually.
 */
@Component({
  selector: 'app-airline-combobox',
  imports: [LucideChevronDown],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => AirlineCombobox), multi: true },
  ],
  host: { class: 'relative block' },
  templateUrl: './airline-combobox.html',
})
export class AirlineCombobox implements ControlValueAccessor {
  private readonly injector = inject(Injector);

  readonly inputId = input.required<string>();
  readonly describedBy = input<string | null>(null);
  readonly invalid = input(false);

  protected readonly query = signal('');
  protected readonly open = signal(false);
  protected readonly activeIndex = signal(-1);
  protected readonly disabled = signal(false);

  protected readonly options = computed(() => searchAirlines(this.query()));
  protected readonly listboxId = computed(() => `${this.inputId()}-listbox`);
  protected readonly activeOptionId = computed(() =>
    this.open() && this.activeIndex() >= 0 ? this.optionId(this.activeIndex()) : null,
  );
  protected readonly statusMessage = computed(() => {
    if (!this.open()) return '';
    const count = this.options().length;
    if (count === 0) return 'No matching airlines. You can keep typing to enter it manually.';
    return `${count} ${count === 1 ? 'airline' : 'airlines'} available. Use up and down arrows to choose.`;
  });

  private readonly inputRef = viewChild.required<ElementRef<HTMLInputElement>>('input');
  private onChange: (value: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: string | null): void {
    this.query.set(value ?? '');
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
    this.disabled.set(isDisabled);
  }

  protected optionId(index: number): string {
    return `${this.inputId()}-option-${index}`;
  }

  protected onInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.query.set(value);
    this.onChange(value);
    this.open.set(true);
    this.activeIndex.set(-1);
  }

  protected onKeydown(event: KeyboardEvent): void {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (event.altKey || !this.open()) {
          this.open.set(true);
        } else {
          this.move(1);
        }
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (this.open()) this.move(-1);
        break;
      case 'Enter':
        if (this.open() && this.activeIndex() >= 0) {
          event.preventDefault();
          this.select(this.options()[this.activeIndex()]);
        }
        break;
      case 'Escape':
        if (this.open()) {
          event.preventDefault();
          event.stopPropagation();
          this.close();
        }
        break;
      case 'Tab':
        this.close();
        break;
    }
  }

  protected onBlur(): void {
    this.close();
    // Snap exact (case/accent-insensitive) name matches to the canonical spelling.
    const canonical = canonicalAirlineName(this.query());
    if (canonical && canonical !== this.query()) {
      this.query.set(canonical);
      this.onChange(canonical);
    }
    this.onTouched();
  }

  protected toggle(): void {
    if (this.disabled()) return;
    this.open.update((open) => !open);
    this.activeIndex.set(-1);
    this.inputRef().nativeElement.focus();
  }

  protected select(airline: Airline): void {
    this.query.set(airline.name);
    this.onChange(airline.name);
    this.close();
    this.inputRef().nativeElement.focus();
  }

  private move(delta: number): void {
    const count = this.options().length;
    if (count === 0) return;
    this.activeIndex.update((index) =>
      index < 0 && delta < 0 ? count - 1 : (index + delta + count) % count,
    );
    const id = this.activeOptionId();
    afterNextRender(() => document.getElementById(id ?? '')?.scrollIntoView({ block: 'nearest' }), {
      injector: this.injector,
    });
  }

  private close(): void {
    this.open.set(false);
    this.activeIndex.set(-1);
  }
}

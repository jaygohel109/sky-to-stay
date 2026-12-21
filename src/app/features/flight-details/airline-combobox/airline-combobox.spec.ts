import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

import { blur, pressKey, query, typeInto } from '../../../../testing/dom';
import { AirlineCombobox } from './airline-combobox';

@Component({
  imports: [AirlineCombobox, ReactiveFormsModule],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<label for="airline">Airline</label
    ><app-airline-combobox inputId="airline" [formControl]="control" />`,
})
class HostComponent {
  readonly control = new FormControl('', { nonNullable: true });
}

describe('AirlineCombobox', () => {
  let fixture: ComponentFixture<HostComponent>;
  let input: HTMLInputElement;
  let listbox: HTMLElement;

  beforeEach(async () => {
    fixture = TestBed.createComponent(HostComponent);
    await fixture.whenStable();
    input = query<HTMLInputElement>(fixture.nativeElement, '#airline');
    listbox = query(fixture.nativeElement, '[role="listbox"]');
  });

  async function type(value: string) {
    typeInto(input, value);
    await fixture.whenStable();
  }

  async function press(key: string) {
    pressKey(input, key);
    await fixture.whenStable();
  }

  const options = () => Array.from(listbox.querySelectorAll('[role="option"]'));

  it('exposes combobox semantics linked to its listbox', () => {
    expect(input.getAttribute('role')).toBe('combobox');
    expect(input.getAttribute('aria-autocomplete')).toBe('list');
    expect(input.getAttribute('aria-controls')).toBe(listbox.id);
    expect(input.getAttribute('aria-expanded')).toBe('false');
  });

  it('suggests matching airlines as the traveler types', async () => {
    await type('jet');
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(listbox.hidden).toBe(false);
    expect(options()[0].textContent).toContain('JetBlue');
  });

  it('supports choosing a suggestion with the keyboard', async () => {
    await type('south');
    await press('ArrowDown');
    expect(input.getAttribute('aria-activedescendant')).toBe(options()[0].id);
    expect(options()[0].getAttribute('aria-selected')).toBe('true');

    await press('Enter');
    expect(fixture.componentInstance.control.value).toBe('Southwest Airlines');
    expect(input.getAttribute('aria-expanded')).toBe('false');
  });

  it('wraps around with the arrow keys', async () => {
    await type('dl');
    await press('ArrowUp');
    await press('ArrowDown');
    await press('ArrowUp');
    expect(input.getAttribute('aria-activedescendant')).toBe(options()[options().length - 1].id);
  });

  it('closes on Escape without changing the value', async () => {
    await type('del');
    await press('Escape');
    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(fixture.componentInstance.control.value).toBe('del');
  });

  it('accepts airlines that are not in the list', async () => {
    await type('Island Hopper Air');
    blur(input);
    await fixture.whenStable();
    expect(fixture.componentInstance.control.value).toBe('Island Hopper Air');
    expect(fixture.componentInstance.control.touched).toBe(true);
  });

  it('snaps an exact name typed in a different case to the canonical spelling', async () => {
    await type('delta air lines');
    blur(input);
    await fixture.whenStable();
    expect(fixture.componentInstance.control.value).toBe('Delta Air Lines');
  });

  it('selects an option on click', async () => {
    await type('united');
    (options()[0] as HTMLElement).click();
    await fixture.whenStable();
    expect(fixture.componentInstance.control.value).toBe('United Airlines');
  });
});

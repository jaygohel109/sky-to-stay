import { TestBed } from '@angular/core/testing';

import {
  ArrivalsBoard,
  BOARD_DESTINATIONS,
  boardRow,
  DESTINATION_WIDTH,
  NOTE_WIDTH,
  VISIBLE_ROWS,
} from './arrivals-board';

describe('ArrivalsBoard', () => {
  it('pads destinations and notes into fixed-width columns', () => {
    const row = boardRow(['ORLANDO', 'THEME PARKS']);
    expect(row).toHaveLength(DESTINATION_WIDTH + NOTE_WIDTH);
    expect(row.slice(0, DESTINATION_WIDTH).trimEnd()).toBe('ORLANDO');
    expect(row.slice(DESTINATION_WIDTH).trimEnd()).toBe('THEME PARKS');
  });

  it('fits every destination and note without truncation', () => {
    for (const [destination, note] of BOARD_DESTINATIONS) {
      expect(destination.length).toBeLessThanOrEqual(DESTINATION_WIDTH);
      expect(note.length).toBeLessThanOrEqual(NOTE_WIDTH);
    }
  });

  it('renders a static, hidden-from-assistive-technology board without motion', async () => {
    // jsdom has no matchMedia, which the board treats as a reduced-motion preference.
    const fixture = TestBed.createComponent(ArrivalsBoard);
    await fixture.whenStable();
    const host: HTMLElement = fixture.nativeElement;

    expect(host.getAttribute('aria-hidden')).toBe('true');
    const rows = Array.from(host.querySelectorAll('.board-row'));
    expect(rows).toHaveLength(VISIBLE_ROWS);
    expect(rows[0].textContent?.replace(/\s+/g, ' ').trim()).toBe('ORLANDO THEME PARKS');
    expect(host.querySelectorAll('.tile')).toHaveLength(
      VISIBLE_ROWS * (DESTINATION_WIDTH + NOTE_WIDTH),
    );
  });
});

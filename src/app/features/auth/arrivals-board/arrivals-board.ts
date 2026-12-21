import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  signal,
} from '@angular/core';
import { LucidePlaneLanding } from '@lucide/angular';

import { prefersReducedMotion } from '../../../shared/utilities/motion';

/** Destinations served by Monster Reservations Group, with a short note on what awaits. */
export const BOARD_DESTINATIONS: readonly (readonly [destination: string, note: string])[] = [
  ['ORLANDO', 'THEME PARKS'],
  ['MYRTLE BEACH', 'SUN & SAND'],
  ['LAS VEGAS', 'SHOWTIME'],
  ['CANCUN', 'TURQUOISE'],
  ['BRANSON', 'LIVE SHOWS'],
  ['PUERTO VALLARTA', 'SUNSETS'],
  ['LAKE TAHOE', 'ALPINE AIR'],
  ['JAMAICA', 'ISLAND TIME'],
  ['ARUBA', 'TRADE WINDS'],
  ['PUNTA CANA', 'PALM BEACHES'],
];

export const DESTINATION_WIDTH = 15;
export const NOTE_WIDTH = 12;
export const VISIBLE_ROWS = 4;
const ROW_WIDTH = DESTINATION_WIDTH + NOTE_WIDTH;
const FLAP_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ&';
const TICK_MS = 55;
const STAGGER_TICKS = 0.45;
const CYCLE_MS = 3200;

export function boardRow([destination, note]: readonly [string, string]): string {
  return (
    destination.padEnd(DESTINATION_WIDTH).slice(0, DESTINATION_WIDTH) +
    note.padEnd(NOTE_WIDTH).slice(0, NOTE_WIDTH)
  );
}

/**
 * Decorative split-flap "Arrivals" board that flips through Monster destinations.
 * Hidden from assistive technology; shows a static board when reduced motion is preferred.
 */
@Component({
  selector: 'app-arrivals-board',
  imports: [LucidePlaneLanding],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', class: 'block' },
  styleUrl: './arrivals-board.css',
  template: `
    <div class="board">
      <div class="flex items-center justify-between gap-4 pb-3">
        <span class="flex items-center gap-2 text-sun-400">
          <svg lucidePlaneLanding [size]="18"></svg>
          <span class="text-sm font-extrabold tracking-[0.28em]">ARRIVALS</span>
        </span>
        <span class="text-[0.65rem] font-bold tracking-[0.22em] text-white/70">
          FROM RUNWAY TO RESORT
        </span>
      </div>
      <div class="board-head">
        <span [style.width.em]="destinationWidthEm">DESTINATION</span>
        <span>ON ARRIVAL</span>
      </div>
      @for (row of tiles(); track $index) {
        <div class="board-row">
          <span class="flex">
            @for (ch of row.destination; track $index + ch) {
              <span class="tile">{{ ch }}</span>
            }
          </span>
          <span class="flex">
            @for (ch of row.note; track $index + ch) {
              <span class="tile tile-note">{{ ch }}</span>
            }
          </span>
        </div>
      }
    </div>
  `,
})
export class ArrivalsBoard {
  protected readonly destinationWidthEm = DESTINATION_WIDTH * 1.17;
  protected readonly rows = signal<string[]>(
    BOARD_DESTINATIONS.slice(0, VISIBLE_ROWS).map((entry) => boardRow(entry)),
  );

  /** Rows split into tiles; a changed character re-creates its tile, replaying the flap. */
  protected readonly tiles = computed(() =>
    this.rows().map((row) => ({
      destination: [...row.slice(0, DESTINATION_WIDTH)],
      note: [...row.slice(DESTINATION_WIDTH)],
    })),
  );

  private readonly timers: ReturnType<typeof setInterval>[] = [];
  private flapTimer: ReturnType<typeof setInterval> | null = null;
  /** Per-tile queue of upcoming characters; null entries are stagger delays. */
  private queues: (string | null)[][][] = [];
  private nextDestination = VISIBLE_ROWS;
  private nextRow = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
    afterNextRender(() => {
      if (prefersReducedMotion()) return;
      const blank = ' '.repeat(ROW_WIDTH);
      const targets = this.rows();
      this.rows.set(targets.map(() => blank));
      this.queues = targets.map(() => Array.from({ length: ROW_WIDTH }, () => []));
      targets.forEach((target, r) => this.flipRow(r, target, r * 6));
      this.timers.push(setInterval(() => this.advance(), CYCLE_MS));
    });
  }

  private advance(): void {
    if (document.hidden) return;
    const entry = BOARD_DESTINATIONS[this.nextDestination % BOARD_DESTINATIONS.length];
    this.flipRow(this.nextRow, boardRow(entry), 0);
    this.nextDestination += 1;
    this.nextRow = (this.nextRow + 1) % VISIBLE_ROWS;
  }

  /** Queues a flap sequence for every tile in the row whose character changes. */
  private flipRow(row: number, target: string, delayTicks: number): void {
    const current = this.rows()[row];
    for (let i = 0; i < ROW_WIDTH; i++) {
      if (current[i] === target[i]) continue;
      const delay = Array<null>(delayTicks + Math.round(i * STAGGER_TICKS)).fill(null);
      const spins = Array.from(
        { length: 3 + Math.floor(Math.random() * 4) },
        () => FLAP_ALPHABET[Math.floor(Math.random() * FLAP_ALPHABET.length)],
      );
      this.queues[row][i] = [...delay, ...spins, target[i]];
    }
    this.flapTimer ??= setInterval(() => this.tick(), TICK_MS);
  }

  private tick(): void {
    let active = false;
    const next = this.rows().map((row, r) => {
      const chars = row.split('');
      this.queues[r].forEach((queue, i) => {
        if (queue.length === 0) return;
        active = true;
        const ch = queue.shift();
        if (ch != null) chars[i] = ch;
      });
      return chars.join('');
    });
    this.rows.set(next);
    if (!active && this.flapTimer) {
      clearInterval(this.flapTimer);
      this.flapTimer = null;
    }
  }

  private stop(): void {
    this.timers.forEach((timer) => clearInterval(timer));
    if (this.flapTimer) clearInterval(this.flapTimer);
  }
}

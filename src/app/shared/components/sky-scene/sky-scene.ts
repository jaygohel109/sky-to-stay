import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';

import { prefersReducedMotion } from '../../utilities/motion';
import { DEFAULT_SKY_HOUR, HORIZON_Y, skyAt } from '../../utilities/sky';

type Point = readonly [number, number];

/** Approach path (cubic Bézier) from cruising altitude to the runway threshold. */
const APPROACH: readonly [Point, Point, Point, Point] = [
  [26, 30],
  [118, 34],
  [160, 108],
  [214, 113.5],
];
/** Progress beyond 1 rolls the plane along the runway, up to this value. */
export const ROLLOUT_END = 1.3;
const ROLLOUT_DISTANCE = 62;

const STARS: readonly (readonly [x: number, y: number, r: number])[] = [
  [18, 14, 0.9],
  [44, 40, 0.6],
  [70, 10, 0.7],
  [96, 58, 0.5],
  [124, 22, 1],
  [150, 8, 0.6],
  [176, 46, 0.7],
  [204, 16, 0.5],
  [230, 36, 0.9],
  [258, 9, 0.6],
  [284, 52, 0.5],
  [306, 24, 0.8],
  [332, 12, 0.6],
  [358, 40, 0.7],
  [384, 20, 0.9],
  [60, 76, 0.5],
  [190, 70, 0.6],
  [300, 80, 0.5],
  [372, 70, 0.6],
  [12, 60, 0.6],
];

let nextId = 0;

function bezierPoint(t: number): Point {
  const [p0, p1, p2, p3] = APPROACH;
  const u = 1 - t;
  const at = (i: 0 | 1) =>
    u * u * u * p0[i] + 3 * u * u * t * p1[i] + 3 * u * t * t * p2[i] + t * t * t * p3[i];
  return [at(0), at(1)];
}

function bezierAngle(t: number): number {
  const [p0, p1, p2, p3] = APPROACH;
  const u = 1 - t;
  const d = (i: 0 | 1) =>
    3 * u * u * (p1[i] - p0[i]) + 6 * u * t * (p2[i] - p1[i]) + 3 * t * t * (p3[i] - p2[i]);
  return (Math.atan2(d(1), d(0)) * 180) / Math.PI;
}

/** Control points of the approach curve cut at `t` (de Casteljau), for the contrail. */
function approachUntil(t: number): string {
  const [p0, p1, p2] = APPROACH;
  const lerp = (a: Point, b: Point): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const a = lerp(p0, p1);
  const b = lerp(lerp(p0, p1), lerp(p1, p2));
  const end = bezierPoint(t);
  const f = (p: Point) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  return `M${f(p0)} C${f(a)} ${f(b)} ${f(end)}`;
}

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/**
 * Decorative coastal scene: the sky follows the arrival hour, and a plane descends along its
 * approach as `progress` goes from 0 (cruising) to 1 (touchdown), then rolls out towards the
 * resort up to {@link ROLLOUT_END}. Changes animate smoothly unless reduced motion is preferred.
 */
@Component({
  selector: 'app-sky-scene',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true', class: 'block overflow-hidden' },
  template: `
    <svg
      viewBox="0 0 400 170"
      preserveAspectRatio="xMidYMid slice"
      class="block h-full w-full"
      focusable="false"
    >
      <defs>
        <linearGradient [attr.id]="ids.sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" [attr.stop-color]="sky().skyTop" />
          <stop offset="1" [attr.stop-color]="sky().skyBottom" />
        </linearGradient>
        <linearGradient [attr.id]="ids.sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" [attr.stop-color]="sky().sea" />
          <stop offset="1" [attr.stop-color]="sky().sea" stop-opacity="0.75" />
        </linearGradient>
        <radialGradient [attr.id]="ids.glow">
          <stop offset="0" stop-color="#fff6d6" stop-opacity="0.75" />
          <stop offset="1" stop-color="#fff6d6" stop-opacity="0" />
        </radialGradient>
      </defs>

      <rect width="400" height="170" [attr.fill]="'url(#' + ids.sky + ')'" />

      @if (sky().starOpacity > 0) {
        <g fill="#ffffff" [attr.opacity]="sky().starOpacity">
          @for (star of stars; track $index) {
            <circle [attr.cx]="star[0]" [attr.cy]="star[1]" [attr.r]="star[2]" />
          }
        </g>
      }

      @if (sky().sun; as sun) {
        <circle [attr.cx]="sun.x" [attr.cy]="sun.y" r="34" [attr.fill]="'url(#' + ids.glow + ')'" />
        <circle [attr.cx]="sun.x" [attr.cy]="sun.y" r="13" [attr.fill]="sun.color" />
      }
      @if (sky().moon; as moon) {
        <circle
          [attr.cx]="moon.x"
          [attr.cy]="moon.y"
          r="24"
          [attr.fill]="'url(#' + ids.glow + ')'"
          opacity="0.5"
        />
        <circle [attr.cx]="moon.x" [attr.cy]="moon.y" r="9" fill="#f4f0e1" />
        <circle [attr.cx]="moon.x - 2.5" [attr.cy]="moon.y - 2" r="1.8" fill="#dcd6c2" />
        <circle [attr.cx]="moon.x + 3" [attr.cy]="moon.y + 2.5" r="1.2" fill="#dcd6c2" />
      }

      <!-- Sea, with the sun or moon reflected on the water. -->
      <rect
        [attr.y]="horizon"
        width="400"
        [attr.height]="170 - horizon"
        [attr.fill]="'url(#' + ids.sea + ')'"
      />
      @if (reflection(); as glint) {
        <g [attr.fill]="glint.color">
          <rect
            [attr.x]="glint.x - 16"
            [attr.y]="horizon + 3"
            width="32"
            height="1.6"
            rx="0.8"
            opacity="0.55"
          />
          <rect
            [attr.x]="glint.x - 11"
            [attr.y]="horizon + 8"
            width="22"
            height="1.4"
            rx="0.7"
            opacity="0.4"
          />
          <rect
            [attr.x]="glint.x - 6"
            [attr.y]="horizon + 14"
            width="12"
            height="1.2"
            rx="0.6"
            opacity="0.3"
          />
        </g>
      }
      <g fill="none" stroke="#ffffff" stroke-linecap="round" opacity="0.22" stroke-width="1.2">
        <path d="M14 136c6-3 12-3 18 0s12 3 18 0" />
        <path d="M92 150c6-3 12-3 18 0s12 3 18 0 12-3 18 0" />
        <path d="M30 160c6-3 12-3 18 0" />
      </g>

      <!-- Island with runway, resort bungalow and palms. -->
      <path
        [attr.d]="'M184 ' + (horizon + 2) + 'C206 112 250 112.5 400 111.5V170H164Z'"
        [attr.fill]="sky().land"
      />
      <rect x="196" y="115.6" width="96" height="4.4" rx="1" fill="#3a3f44" />
      <path d="M202 117.8h86" stroke="#f5f5f0" stroke-width="0.7" stroke-dasharray="5 4" />
      @if (sky().starOpacity > 0.2) {
        <g fill="#f9c54b" [attr.opacity]="sky().starOpacity">
          @for (x of runwayLights; track x) {
            <circle [attr.cx]="x" cy="121.4" r="0.9" />
          }
        </g>
      }
      <g [attr.fill]="silhouette()">
        <path d="M298 112.5h24v-9l-12-7-12 7Z" />
        <rect x="306.5" y="105" width="7" height="7.5" [attr.fill]="windowColor()" />
      </g>
      <g
        fill="none"
        [attr.stroke]="silhouette()"
        stroke-linecap="round"
        transform="translate(-24 0)"
      >
        <path d="M364 113c2-12 1-22-3-31" stroke-width="2.6" />
        <path
          d="M361 82c-6-5-14-5-20 1M361 82c5-6 13-7 20-2M361 82c-3-7-10-11-17-10M361 82c3-7 9-10 15-9M361 82c-1 7-6 12-11 15M361 82c2 6 7 10 13 12"
          stroke-width="2"
        />
        <path d="M384 113c1-9 0-16-3-23" stroke-width="2.2" />
        <path
          d="M381 90c-5-4-11-4-16 1M381 90c4-5 10-6 16-2M381 90c-2-6-8-9-13-8M381 90c-1 6-5 10-9 12M381 90c2 5 6 8 11 9"
          stroke-width="1.7"
        />
      </g>

      <!-- Planned approach and contrail. -->
      <path
        [attr.d]="fullApproach"
        fill="none"
        stroke="#ffffff"
        stroke-opacity="0.35"
        stroke-width="0.9"
        stroke-dasharray="2 4"
      />
      @if (shown() > 0.01) {
        <path
          [attr.d]="trail()"
          fill="none"
          stroke="#ffffff"
          stroke-opacity="0.75"
          stroke-width="1.6"
          stroke-linecap="round"
        />
      }

      <g [attr.transform]="planeTransform()">
        <path
          fill="#ffffff"
          d="M-15 0c0-2 3-3.2 7-3.2h17c3.4 0 6.3 1.6 7.6 3.2-1.3 1.5-4.2 2.4-7.6 2.4H-9c-3.6 0-6-1-6-2.4Z"
        />
        <path fill="#ffffff" d="M-14 -2.2-17.5-10h3.6l5.6 6.8Z" />
        <path fill="#d7e1e6" d="M-3 0.4h7l-7.2 6.2h-3.4Z" />
        <path fill="#2a6226" d="M-15.2-1.2h31.6v1.1h-31.6Z" opacity="0.85" />
        <circle cx="12.5" cy="-1.3" r="0.9" fill="#0e2411" opacity="0.6" />
      </g>
    </svg>
  `,
})
export class SkyScene {
  /** Arrival hour (0–24); null shows the default golden-hour sky. */
  readonly hour = input<number | null>(null);
  /** 0 = cruising, 1 = touchdown, up to {@link ROLLOUT_END} = rolled out towards the resort. */
  readonly progress = input(0);
  /** Animate from cruising altitude on first render, e.g. for the confirmation landing. */
  readonly animateFromStart = input(false);

  private readonly id = nextId++;
  protected readonly ids = {
    sky: `sky-${this.id}`,
    sea: `sea-${this.id}`,
    glow: `glow-${this.id}`,
  };
  protected readonly horizon = HORIZON_Y;
  protected readonly stars = STARS;
  protected readonly runwayLights = [198, 216, 234, 252, 270, 288];
  protected readonly fullApproach = approachUntil(1);

  protected readonly sky = computed(() => skyAt(this.hour() ?? DEFAULT_SKY_HOUR));
  protected readonly silhouette = computed(() =>
    this.sky().starOpacity > 0.5 ? '#070d16' : '#163a1d',
  );
  protected readonly windowColor = computed(() =>
    this.sky().starOpacity > 0.2 ? '#f9c54b' : '#2a6226',
  );
  protected readonly reflection = computed(() => {
    const { sun, moon } = this.sky();
    if (sun) return { x: Math.min(sun.x, 180), color: sun.color };
    if (moon) return { x: Math.min(moon.x, 180), color: '#f4f0e1' };
    return null;
  });

  /** Progress currently drawn; eases towards `progress`. */
  protected readonly shown = signal(0);
  protected readonly trail = computed(() => approachUntil(Math.min(1, this.shown())));
  protected readonly planeTransform = computed(() => {
    const p = this.shown();
    let x: number, y: number, angle: number;
    if (p <= 1) {
      [x, y] = bezierPoint(p);
      // Airliners descend nose-level, so only part of the path angle is shown as pitch.
      angle = Math.min(10, bezierAngle(p) * 0.35);
    } else {
      [x, y] = APPROACH[3];
      x += ((p - 1) / (ROLLOUT_END - 1)) * ROLLOUT_DISTANCE;
      angle = 0;
    }
    const scale = 1 + Math.min(1, p) * 0.35;
    return `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${angle.toFixed(2)}) scale(${scale.toFixed(3)})`;
  });

  private frame: number | null = null;
  private firstRun = true;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.cancel());
    effect(() => {
      const target = this.progress();
      untracked(() => this.moveTo(target));
    });
  }

  private moveTo(target: number): void {
    const animate = !prefersReducedMotion() && (!this.firstRun || this.animateFromStart());
    this.firstRun = false;
    this.cancel();
    if (!animate) {
      this.shown.set(target);
      return;
    }
    const from = this.shown();
    const duration = 600 + Math.abs(target - from) * 2200;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      this.shown.set(from + (target - from) * easeInOut(t));
      this.frame = t < 1 ? requestAnimationFrame(step) : null;
    };
    this.frame = requestAnimationFrame(step);
  }

  private cancel(): void {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
  }
}

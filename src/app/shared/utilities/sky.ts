/**
 * Time-of-day sky model for the arrival illustrations. Colors are interpolated between hourly
 * keyframes so the scene changes smoothly as the arrival time changes.
 */

export type SkyPhase = 'night' | 'dawn' | 'morning' | 'afternoon' | 'golden' | 'twilight';

export interface CelestialBody {
  /** Position in the 400 × 170 scene coordinate space. */
  x: number;
  y: number;
}

export interface SkyState {
  phase: SkyPhase;
  label: string;
  caption: string;
  skyTop: string;
  skyBottom: string;
  sea: string;
  land: string;
  sun: (CelestialBody & { color: string }) | null;
  moon: CelestialBody | null;
  /** 0 (daylight) to 1 (full night). */
  starOpacity: number;
}

/** Golden hour: shown before a traveler has chosen an arrival time. */
export const DEFAULT_SKY_HOUR = 18.4;

/** Scene horizon, shared with the illustration. */
export const HORIZON_Y = 118;

interface Keyframe {
  hour: number;
  skyTop: string;
  skyBottom: string;
  sea: string;
  land: string;
}

const KEYFRAMES: readonly Keyframe[] = [
  { hour: 0, skyTop: '#0b1330', skyBottom: '#1d2a52', sea: '#0c1a30', land: '#141c2a' },
  { hour: 4.5, skyTop: '#121a3d', skyBottom: '#2c3463', sea: '#111f38', land: '#182033' },
  { hour: 6, skyTop: '#3d4f8a', skyBottom: '#f2a37a', sea: '#2f5a7e', land: '#7a6a5a' },
  { hour: 7.5, skyTop: '#5fa3d9', skyBottom: '#f7dcb4', sea: '#2a86ad', land: '#d9c19a' },
  { hour: 10, skyTop: '#3e97de', skyBottom: '#bfe4f6', sea: '#1b93bf', land: '#e8d4ab' },
  { hour: 14, skyTop: '#3a94dc', skyBottom: '#c9eaf8', sea: '#1898c4', land: '#ead6ad' },
  { hour: 16.5, skyTop: '#5b9fd6', skyBottom: '#f3dcae', sea: '#2290b3', land: '#e3c99c' },
  { hour: 18.4, skyTop: '#f0894e', skyBottom: '#ffd479', sea: '#3c7fa2', land: '#d0a06c' },
  { hour: 19.75, skyTop: '#4b3a78', skyBottom: '#ee8a6c', sea: '#344a6e', land: '#6e5560' },
  { hour: 21, skyTop: '#131b3e', skyBottom: '#2a3262', sea: '#0f1b33', land: '#161e2e' },
  { hour: 24, skyTop: '#0b1330', skyBottom: '#1d2a52', sea: '#0c1a30', land: '#141c2a' },
];

const PHASES: readonly { until: number; phase: SkyPhase; label: string; caption: string }[] = [
  { until: 5, phase: 'night', label: 'Night arrival', caption: 'Landing under the stars.' },
  { until: 7.5, phase: 'dawn', label: 'Sunrise arrival', caption: 'First light over the water.' },
  {
    until: 12,
    phase: 'morning',
    label: 'Morning arrival',
    caption: 'The whole day ahead of you.',
  },
  {
    until: 17,
    phase: 'afternoon',
    label: 'Afternoon arrival',
    caption: 'Plenty of sunshine left to enjoy.',
  },
  {
    until: 19.75,
    phase: 'golden',
    label: 'Golden-hour arrival',
    caption: 'Sunset views on the way in.',
  },
  {
    until: 20.5,
    phase: 'twilight',
    label: 'Twilight arrival',
    caption: 'Arriving as the sky turns violet.',
  },
  { until: 24, phase: 'night', label: 'Night arrival', caption: 'Landing under the stars.' },
];

const SUNRISE = 5.5;
const SUNSET = 20;
const MOONRISE = 19.75;
const MOON_HOURS = 24 - MOONRISE + 6;

/** Converts `HH:mm` to fractional hours, e.g. "18:30" → 18.5. Null for anything else. */
export function hourFromTime(time: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)/.exec(time);
  return match ? Number(match[1]) + Number(match[2]) / 60 : null;
}

export function skyAt(hour: number): SkyState {
  const h = ((hour % 24) + 24) % 24;
  const next = KEYFRAMES.findIndex((frame) => frame.hour > h);
  const [from, to] = [KEYFRAMES[next - 1], KEYFRAMES[next]];
  const t = (h - from.hour) / (to.hour - from.hour);
  const phase = PHASES.find((entry) => h < entry.until) ?? PHASES[PHASES.length - 1];

  return {
    phase: phase.phase,
    label: phase.label,
    caption: phase.caption,
    skyTop: mixHex(from.skyTop, to.skyTop, t),
    skyBottom: mixHex(from.skyBottom, to.skyBottom, t),
    sea: mixHex(from.sea, to.sea, t),
    land: mixHex(from.land, to.land, t),
    sun: sunAt(h),
    moon: moonAt(h),
    starOpacity: starOpacityAt(h),
  };
}

function sunAt(h: number): SkyState['sun'] {
  if (h < SUNRISE || h > SUNSET) return null;
  const t = (h - SUNRISE) / (SUNSET - SUNRISE);
  const elevation = Math.sin(Math.PI * t);
  return {
    x: round(30 + t * 340),
    y: round(HORIZON_Y - 6 - elevation * 86),
    // Deep orange near the horizon, pale yellow overhead.
    color: mixHex('#ff9440', '#fff4bf', Math.min(1, elevation * 1.4)),
  };
}

function moonAt(h: number): CelestialBody | null {
  if (h < MOONRISE && h > 6) return null;
  const t = ((h - MOONRISE + 24) % 24) / MOON_HOURS;
  return { x: round(40 + t * 320), y: round(HORIZON_Y - 14 - Math.sin(Math.PI * t) * 72) };
}

function starOpacityAt(h: number): number {
  if (h >= 21 || h < 4) return 1;
  if (h >= MOONRISE) return round((h - MOONRISE) / (21 - MOONRISE));
  if (h < 6) return round(1 - (h - 4) / 2);
  return 0;
}

/** Linear interpolation between two `#rrggbb` colors. */
export function mixHex(a: string, b: string, t: number): string {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return (
    '#' +
    [0, 1, 2]
      .map((i) => Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * t))
      .map((value) => value.toString(16).padStart(2, '0'))
      .join('')
  );
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

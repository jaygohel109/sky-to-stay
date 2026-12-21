/**
 * Date and time helpers for arrival details.
 *
 * Arrival dates are calendar dates at the arrival airport, not instants in time, so they are
 * handled as `YYYY-MM-DD` strings throughout. `Date#toISOString()` is never used to produce
 * them because it converts to UTC and can shift the date by a day.
 */

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/;

/** The calendar date of `date` in the browser's local timezone, as `YYYY-MM-DD`. */
export function toIsoDate(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function addYears(isoDate: string, years: number): string {
  const date = parseIsoDate(isoDate);
  if (!date) throw new Error(`Invalid ISO date: ${isoDate}`);
  const target = new Date(date.getFullYear() + years, date.getMonth(), date.getDate());
  // Feb 29 + 1 year rolls into March; clamp back to Feb 28 instead.
  if (target.getMonth() !== date.getMonth()) target.setDate(0);
  return toIsoDate(target);
}

/** Parses `YYYY-MM-DD` into a local-midnight Date, rejecting impossible dates like 2027-02-30. */
export function parseIsoDate(value: string): Date | null {
  const match = ISO_DATE.exec(value);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const date = new Date(year, month - 1, day);
  date.setFullYear(year); // Years 0–99 would otherwise be mapped to 1900–1999.
  const valid =
    date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  return valid ? date : null;
}

/** Normalizes `HH:mm` or `HH:mm:ss` to `HH:mm`; returns null for anything else. */
export function normalizeTime(value: string): string | null {
  const match = TIME.exec(value.trim());
  return match ? `${match[1]}:${match[2]}` : null;
}

/** e.g. "Thursday, April 1, 2027" */
export function formatArrivalDate(isoDate: string, locale = 'en-US'): string {
  const date = parseIsoDate(isoDate);
  if (!date) return isoDate;
  return new Intl.DateTimeFormat(locale, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(date);
}

/** e.g. "Thu, Apr 1" */
export function formatShortDate(isoDate: string, locale = 'en-US'): string {
  const date = parseIsoDate(isoDate);
  if (!date) return isoDate;
  return new Intl.DateTimeFormat(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(date);
}

/**
 * Whole calendar days from `today` (local date) until `isoDate`; null for invalid or past dates.
 * Compared as UTC day numbers so daylight-saving changes never produce fractional days.
 */
export function daysUntil(isoDate: string, today: Date): number | null {
  const target = parseIsoDate(isoDate);
  if (!target) return null;
  const toDayNumber = (date: Date) =>
    Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000;
  const days = toDayNumber(target) - toDayNumber(today);
  return days >= 0 ? days : null;
}

/** Friendly countdown copy for the number of days until arrival. */
export function countdownLabel(days: number): string {
  if (days === 0) return 'Your vacation starts today!';
  if (days === 1) return 'Your vacation starts tomorrow!';
  return `Your vacation starts in ${days.toLocaleString('en-US')} days`;
}

/** e.g. "2:30 PM" */
export function formatArrivalTime(time: string, locale = 'en-US'): string {
  const normalized = normalizeTime(time);
  if (!normalized) return time;
  const [hours, minutes] = normalized.split(':').map(Number);
  return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(
    new Date(2000, 0, 1, hours, minutes),
  );
}

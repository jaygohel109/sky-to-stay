/**
 * Server-side contract and validation for flight arrival submissions.
 *
 * This validation is intentionally independent of the Angular form validation:
 * the browser can never be trusted, so every field is re-checked and normalized here
 * before anything is forwarded to the Monster Reservations Group API.
 */

/** Exact upstream payload shape defined by the Monster Reservations Group API contract. */
export interface FlightInfoPayload {
  airline: string;
  arrivalDate: string;
  arrivalTime: string;
  flightNumber: string;
  numOfGuests: number;
  comments?: string;
}

export const FLIGHT_INFO_LIMITS = {
  airlineMinLength: 2,
  airlineMaxLength: 80,
  guestsMin: 1,
  guestsMax: 20,
  commentsMaxLength: 500,
  /** Arrival dates further ahead than this are almost certainly typos. */
  maxDaysAhead: 731,
} as const;

export type FlightInfoField = keyof FlightInfoPayload;

export type FieldErrorCode = 'required' | 'invalid' | 'too_long' | 'out_of_range';

export interface FieldError {
  field: FlightInfoField | 'body';
  code: FieldErrorCode | 'unexpected_property';
}

export type ValidationResult =
  { ok: true; value: FlightInfoPayload } | { ok: false; errors: FieldError[] };

const ALLOWED_KEYS: ReadonlySet<string> = new Set<FlightInfoField>([
  'airline',
  'arrivalDate',
  'arrivalTime',
  'flightNumber',
  'numOfGuests',
  'comments',
]);

/**
 * Optional 2-character IATA designator (or 3-letter ICAO designator), 1–4 digit
 * flight number, and an optional operational suffix letter. Examples: DL1234, B6123,
 * U21234, DAL123, 123. Deliberately permissive to avoid rejecting real flights.
 */
const FLIGHT_NUMBER_PATTERN = /^(?:[A-Z0-9]{2}[A-Z]?)?\d{1,4}[A-Z]?$/;
const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
// eslint-disable-next-line no-control-regex
const ANY_CONTROL_CHARACTER = /[\u0000-\u001F\u007F]/;

const MS_PER_DAY = 86_400_000;
/** The earliest timezone on Earth is UTC-12 and the latest is UTC+14. */
const EARLIEST_UTC_OFFSET_HOURS = -12;
const LATEST_UTC_OFFSET_HOURS = 14;

export function validateFlightInfo(input: unknown, now: Date = new Date()): ValidationResult {
  if (!isPlainObject(input)) {
    return { ok: false, errors: [{ field: 'body', code: 'invalid' }] };
  }

  const errors: FieldError[] = [];

  if (Object.keys(input).some((key) => !ALLOWED_KEYS.has(key))) {
    errors.push({ field: 'body', code: 'unexpected_property' });
  }

  const airline = normalizeAirline(input['airline']);
  const flightNumber = normalizeFlightNumber(input['flightNumber']);
  const arrivalDate = normalizeArrivalDate(input['arrivalDate'], now);
  const arrivalTime = normalizeArrivalTime(input['arrivalTime']);
  const numOfGuests = normalizeGuests(input['numOfGuests']);
  const comments = normalizeComments(input['comments']);

  collect(errors, 'airline', airline);
  collect(errors, 'flightNumber', flightNumber);
  collect(errors, 'arrivalDate', arrivalDate);
  collect(errors, 'arrivalTime', arrivalTime);
  collect(errors, 'numOfGuests', numOfGuests);
  collect(errors, 'comments', comments);

  if (
    errors.length > 0 ||
    !airline.ok ||
    !flightNumber.ok ||
    !arrivalDate.ok ||
    !arrivalTime.ok ||
    !numOfGuests.ok ||
    !comments.ok
  ) {
    return { ok: false, errors };
  }

  // Build the upstream payload explicitly so that no unexpected property can leak through.
  const value: FlightInfoPayload = {
    airline: airline.value,
    arrivalDate: arrivalDate.value,
    arrivalTime: arrivalTime.value,
    flightNumber: flightNumber.value,
    numOfGuests: numOfGuests.value,
  };
  if (comments.value !== undefined) {
    value.comments = comments.value;
  }
  return { ok: true, value };
}

type FieldResult<T> = { ok: true; value: T } | { ok: false; code: FieldErrorCode };

function collect<T>(errors: FieldError[], field: FlightInfoField, result: FieldResult<T>): void {
  if (!result.ok) {
    errors.push({ field, code: result.code });
  }
}

function normalizeAirline(raw: unknown): FieldResult<string> {
  if (typeof raw !== 'string') return { ok: false, code: 'required' };
  const value = raw.trim().replace(/\s+/g, ' ');
  if (value.length === 0) return { ok: false, code: 'required' };
  if (ANY_CONTROL_CHARACTER.test(value)) return { ok: false, code: 'invalid' };
  if (value.length < FLIGHT_INFO_LIMITS.airlineMinLength) return { ok: false, code: 'invalid' };
  if (value.length > FLIGHT_INFO_LIMITS.airlineMaxLength) return { ok: false, code: 'too_long' };
  return { ok: true, value };
}

function normalizeFlightNumber(raw: unknown): FieldResult<string> {
  if (typeof raw !== 'string') return { ok: false, code: 'required' };
  const value = raw.replace(/[\s-]+/g, '').toUpperCase();
  if (value.length === 0) return { ok: false, code: 'required' };
  if (!FLIGHT_NUMBER_PATTERN.test(value)) return { ok: false, code: 'invalid' };
  return { ok: true, value };
}

/**
 * Accepts a calendar date (YYYY-MM-DD). The arrival date is a local date at the arrival
 * airport, and the server does not know that airport's timezone, so a date is only rejected
 * when it is already in the past in every timezone on Earth (or implausibly far ahead).
 */
function normalizeArrivalDate(raw: unknown, now: Date): FieldResult<string> {
  if (typeof raw !== 'string' || raw.trim().length === 0) return { ok: false, code: 'required' };
  const value = raw.trim();
  const match = DATE_PATTERN.exec(value);
  if (!match) return { ok: false, code: 'invalid' };

  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const dateUtc = Date.UTC(year, month - 1, day);
  const parsed = new Date(dateUtc);
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return { ok: false, code: 'invalid' };
  }

  const earliestToday = utcCalendarDay(now, EARLIEST_UTC_OFFSET_HOURS);
  const latestToday = utcCalendarDay(now, LATEST_UTC_OFFSET_HOURS);
  const latestAllowed = latestToday + FLIGHT_INFO_LIMITS.maxDaysAhead * MS_PER_DAY;
  if (dateUtc < earliestToday || dateUtc > latestAllowed) {
    return { ok: false, code: 'out_of_range' };
  }
  return { ok: true, value };
}

/** Midnight (as a UTC timestamp) of the calendar day currently in effect at a UTC offset. */
function utcCalendarDay(now: Date, offsetHours: number): number {
  const shifted = new Date(now.getTime() + offsetHours * 3_600_000);
  return Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate());
}

function normalizeArrivalTime(raw: unknown): FieldResult<string> {
  if (typeof raw !== 'string' || raw.trim().length === 0) return { ok: false, code: 'required' };
  const match = TIME_PATTERN.exec(raw.trim());
  if (!match) return { ok: false, code: 'invalid' };
  return { ok: true, value: `${match[1]}:${match[2]}` };
}

function normalizeGuests(raw: unknown): FieldResult<number> {
  if (raw === undefined || raw === null) return { ok: false, code: 'required' };
  if (typeof raw !== 'number' || !Number.isInteger(raw)) return { ok: false, code: 'invalid' };
  if (raw < FLIGHT_INFO_LIMITS.guestsMin || raw > FLIGHT_INFO_LIMITS.guestsMax) {
    return { ok: false, code: 'out_of_range' };
  }
  return { ok: true, value: raw };
}

function normalizeComments(raw: unknown): FieldResult<string | undefined> {
  if (raw === undefined || raw === null) return { ok: true, value: undefined };
  if (typeof raw !== 'string') return { ok: false, code: 'invalid' };
  const value = raw.replace(/\r\n?/g, '\n').replace(CONTROL_CHARACTERS, '').trim();
  if (value.length === 0) return { ok: true, value: undefined };
  if (value.length > FLIGHT_INFO_LIMITS.commentsMaxLength) return { ok: false, code: 'too_long' };
  return { ok: true, value };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

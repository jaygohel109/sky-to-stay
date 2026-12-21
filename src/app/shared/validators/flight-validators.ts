import type { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

import { FLIGHT_INFO_LIMITS } from '../../core/models/flight-info.models';
import { addYears, normalizeTime, parseIsoDate, toIsoDate } from '../utilities/date-time';
import { normalizeAirline, normalizeFlightNumber } from '../utilities/flight-payload';

/**
 * Optional 2-character IATA designator (or 3-letter ICAO designator), 1–4 digit number and an
 * optional suffix letter: DL1234, B6123, U21234, DAL123, 123. Mirrors the server-side rule.
 */
export const FLIGHT_NUMBER_PATTERN = /^(?:[A-Z0-9]{2}[A-Z]?)?\d{1,4}[A-Z]?$/;

const isBlank = (value: unknown) => value === null || value === undefined || value === '';

/** Like `Validators.required`, but whitespace-only text counts as empty. */
export const requiredText: ValidatorFn = (control) =>
  typeof control.value === 'string' && control.value.trim().length > 0 ? null : { required: true };

export const airlineValidator: ValidatorFn = (control) => {
  if (isBlank(control.value)) return null;
  const airline = normalizeAirline(String(control.value));
  if (airline.length > 0 && airline.length < FLIGHT_INFO_LIMITS.airlineMinLength) {
    return { airlineTooShort: true };
  }
  return airline.length > FLIGHT_INFO_LIMITS.airlineMaxLength ? { airlineTooLong: true } : null;
};

export const flightNumberValidator: ValidatorFn = (control) => {
  if (isBlank(control.value)) return null;
  const flightNumber = normalizeFlightNumber(String(control.value));
  return flightNumber.length === 0 || FLIGHT_NUMBER_PATTERN.test(flightNumber)
    ? null
    : { flightNumber: true };
};

/**
 * Arrival dates must be today or later in the traveler's local calendar, and within the
 * supported booking window. `now` is injectable for deterministic tests.
 */
export function arrivalDateValidator(now: () => Date = () => new Date()): ValidatorFn {
  return (control: AbstractControl<string>): ValidationErrors | null => {
    if (isBlank(control.value)) return null;
    if (!parseIsoDate(control.value)) return { invalidDate: true };
    const today = toIsoDate(now());
    // ISO dates compare correctly as strings.
    if (control.value < today) return { pastDate: true };
    if (control.value > addYears(today, FLIGHT_INFO_LIMITS.maxYearsAhead))
      return { tooFarAhead: true };
    return null;
  };
}

export const arrivalTimeValidator: ValidatorFn = (control) => {
  if (isBlank(control.value)) return null;
  return normalizeTime(String(control.value)) ? null : { invalidTime: true };
};

export const guestCountValidator: ValidatorFn = (control) => {
  const value: unknown = control.value;
  if (isBlank(value)) return { required: true };
  if (typeof value !== 'number' || !Number.isInteger(value)) return { wholeNumber: true };
  if (value < FLIGHT_INFO_LIMITS.guestsMin) return { minGuests: true };
  if (value > FLIGHT_INFO_LIMITS.guestsMax) return { maxGuests: true };
  return null;
};

import type {
  FlightDetailsFormValue,
  FlightInfoPayload,
} from '../../core/models/flight-info.models';
import { normalizeTime } from './date-time';

export function normalizeAirline(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

/** "dl 1234" → "DL1234", "b6-123" → "B6123" */
export function normalizeFlightNumber(value: string): string {
  return value.replace(/[\s-]+/g, '').toUpperCase();
}

export function normalizeComments(value: string): string {
  return value.replace(/\r\n?/g, '\n').trim();
}

/**
 * Converts validated form values into the exact upstream payload: normalized values, a numeric
 * guest count, and `comments` present only when the traveler actually wrote something.
 */
export function toFlightInfoPayload(value: FlightDetailsFormValue): FlightInfoPayload {
  if (value.numOfGuests === null) {
    throw new Error('numOfGuests is required.');
  }
  const payload: FlightInfoPayload = {
    airline: normalizeAirline(value.airline),
    arrivalDate: value.arrivalDate.trim(),
    arrivalTime: normalizeTime(value.arrivalTime) ?? value.arrivalTime.trim(),
    flightNumber: normalizeFlightNumber(value.flightNumber),
    numOfGuests: Number(value.numOfGuests),
  };
  const comments = normalizeComments(value.comments);
  if (comments.length > 0) {
    payload.comments = comments;
  }
  return payload;
}

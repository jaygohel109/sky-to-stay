/**
 * Exact request payload expected by the Monster Reservations Group flight info API.
 * Property names must not change: they are part of the upstream contract.
 */
export interface FlightInfoPayload {
  airline: string;
  /** Calendar date at the arrival airport, ISO 8601 `YYYY-MM-DD`. */
  arrivalDate: string;
  /** 24-hour local time at the arrival airport, `HH:mm`. */
  arrivalTime: string;
  flightNumber: string;
  numOfGuests: number;
  comments?: string;
}

/** Raw values held by the flight details form before normalization. */
export interface FlightDetailsFormValue {
  airline: string;
  flightNumber: string;
  arrivalDate: string;
  arrivalTime: string;
  numOfGuests: number | null;
  comments: string;
}

export const FLIGHT_INFO_LIMITS = {
  airlineMinLength: 2,
  airlineMaxLength: 80,
  guestsMin: 1,
  guestsMax: 20,
  commentsMaxLength: 500,
  /** Arrival dates can be chosen up to two years ahead. */
  maxYearsAhead: 2,
} as const;

export type SubmissionErrorKind =
  | 'invitation'
  | 'session-expired'
  | 'invalid'
  | 'rejected'
  | 'unavailable'
  /** The request may have been accepted; retrying could create a duplicate. */
  | 'uncertain'
  | 'offline'
  | 'unknown';

export interface SubmissionError {
  kind: SubmissionErrorKind;
  title: string;
  message: string;
}

export type SubmissionResult = { ok: true } | { ok: false; error: SubmissionError };

/** A successful submission held in memory for the confirmation screen only. */
export interface ConfirmedSubmission {
  details: FlightInfoPayload;
  submittedAt: Date;
}

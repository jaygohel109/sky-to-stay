import type { FlightInfoPayload } from '../../core/models/flight-info.models';

/**
 * Builds an iCalendar (RFC 5545) event for the traveler's own calendar.
 *
 * The start uses "floating" local time (no time zone), because the traveler enters the local
 * time at the arrival airport and the airport's time zone is unknown. Calendar apps then show
 * it at that wall-clock time. Comments are left out so free-text notes stay in the form.
 */
export function arrivalCalendarEvent(
  details: Pick<
    FlightInfoPayload,
    'airline' | 'flightNumber' | 'arrivalDate' | 'arrivalTime' | 'numOfGuests'
  >,
  options: { now?: Date; uid?: string } = {},
): string {
  const now = options.now ?? new Date();
  const uid = options.uid ?? crypto.randomUUID();
  const date = details.arrivalDate.replaceAll('-', '');
  const time = details.arrivalTime.replace(':', '').slice(0, 4);
  const guests = `${details.numOfGuests} ${details.numOfGuests === 1 ? 'guest' : 'guests'}`;

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Monster Reservations Group//Sky to Stay//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}@sky-to-stay`,
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART:${date}T${time}00`,
    'DURATION:PT1H',
    `SUMMARY:${escapeText(`Landing: ${details.airline} ${details.flightNumber}`)}`,
    `DESCRIPTION:${escapeText(
      `Flight ${details.flightNumber} with ${details.airline}, ${guests}.\n` +
        'Time shown is local to the arrival airport.\n' +
        'Arrival details shared with Monster Reservations Group via Sky to Stay.',
    )}`,
    'TRANSP:TRANSPARENT',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return lines.map(fold).join('\r\n') + '\r\n';
}

/** Escapes TEXT values: backslash, semicolon, comma and newlines. */
function escapeText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/** Folds lines longer than 75 octets, continuing with a leading space. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;
  const parts: string[] = [];
  let current = '';
  for (const char of line) {
    const limit = parts.length === 0 ? 75 : 74;
    if (encoder.encode(current + char).length > limit) {
      parts.push(current);
      current = '';
    }
    current += char;
  }
  parts.push(current);
  return parts.join('\r\n ');
}

function utcStamp(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

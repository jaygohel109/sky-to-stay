import { arrivalCalendarEvent } from './calendar';

describe('arrivalCalendarEvent', () => {
  const details = {
    airline: 'Delta Air Lines',
    flightNumber: 'DL1234',
    arrivalDate: '2027-04-01',
    arrivalTime: '14:30',
    numOfGuests: 2,
  };
  const options = { now: new Date(Date.UTC(2027, 0, 5, 9, 8, 7)), uid: 'test-uid' };

  /** Unfolds continuation lines so assertions can match whole properties. */
  const unfold = (ics: string) => ics.replace(/\r\n /g, '');

  it('creates a CRLF-delimited calendar with one event', () => {
    const ics = arrivalCalendarEvent(details, options);
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(1);
    expect(ics).toContain('UID:test-uid@sky-to-stay\r\n');
    expect(ics).toContain('DTSTAMP:20270105T090807Z\r\n');
  });

  it('starts at the floating local arrival time, with no time zone', () => {
    const ics = arrivalCalendarEvent(details, options);
    expect(ics).toContain('DTSTART:20270401T143000\r\n');
    expect(ics).not.toMatch(/DTSTART[^\r]*Z/);
    expect(ics).not.toContain('TZID');
  });

  it('describes the flight and escapes special characters', () => {
    const ics = unfold(
      arrivalCalendarEvent({ ...details, airline: 'Fly; Comma, Air\\', numOfGuests: 1 }, options),
    );
    expect(ics).toContain('SUMMARY:Landing: Fly\\; Comma\\, Air\\\\ DL1234\r\n');
    expect(ics).toContain('1 guest.\\nTime shown is local to the arrival airport.');
  });

  it('folds long lines at 75 octets', () => {
    const ics = arrivalCalendarEvent({ ...details, airline: 'A'.repeat(70) }, options);
    for (const line of ics.split('\r\n')) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
    expect(unfold(ics)).toContain(`SUMMARY:Landing: ${'A'.repeat(70)} DL1234`);
  });

  it('never includes traveler comments', () => {
    const ics = arrivalCalendarEvent(
      { ...details, comments: 'Private note' } as typeof details,
      options,
    );
    expect(ics).not.toContain('Private note');
  });
});

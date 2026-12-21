import { describe, expect, it } from 'vitest';

import { FLIGHT_INFO_LIMITS, validateFlightInfo } from './flight-info';

// 2027-03-10 15:00 UTC
const NOW = new Date(Date.UTC(2027, 2, 10, 15, 0, 0));

const valid = {
  airline: 'Delta Air Lines',
  arrivalDate: '2027-04-01',
  arrivalTime: '14:30',
  flightNumber: 'DL1234',
  numOfGuests: 2,
};

function errorsFor(input: unknown, now = NOW) {
  const result = validateFlightInfo(input, now);
  return result.ok ? [] : result.errors;
}

describe('validateFlightInfo', () => {
  it('accepts a valid payload and returns exactly the contract properties', () => {
    const result = validateFlightInfo({ ...valid, comments: 'Arriving with a stroller.' }, NOW);
    expect(result).toEqual({
      ok: true,
      value: { ...valid, comments: 'Arriving with a stroller.' },
    });
  });

  it('omits comments when they are absent, null or blank', () => {
    for (const comments of [undefined, null, '', '   \n ']) {
      const result = validateFlightInfo({ ...valid, comments }, NOW);
      expect(result.ok).toBe(true);
      if (result.ok) expect('comments' in result.value).toBe(false);
    }
  });

  it('normalizes whitespace and casing', () => {
    const result = validateFlightInfo(
      {
        ...valid,
        airline: '  Delta   Air Lines ',
        flightNumber: ' dl 1234 ',
        arrivalTime: '14:30:00',
        comments: '  Hello\r\nthere\u0007 ',
      },
      NOW,
    );
    expect(result).toEqual({
      ok: true,
      value: {
        ...valid,
        comments: 'Hello\nthere',
      },
    });
  });

  it('rejects non-object bodies', () => {
    for (const body of [null, undefined, 'text', 42, [valid]]) {
      expect(errorsFor(body)).toEqual([{ field: 'body', code: 'invalid' }]);
    }
  });

  it('rejects unexpected properties instead of forwarding them', () => {
    expect(errorsFor({ ...valid, isAdmin: true })).toContainEqual({
      field: 'body',
      code: 'unexpected_property',
    });
  });

  it('reports every missing required field', () => {
    const fields = errorsFor({}).map((error) => error.field);
    expect(fields).toEqual([
      'airline',
      'flightNumber',
      'arrivalDate',
      'arrivalTime',
      'numOfGuests',
    ]);
  });

  describe('flightNumber', () => {
    it.each(['DL1234', 'B6123', 'U21234', 'DAL123', 'AA1', '1234', 'BA2490A', 'aa-100'])(
      'accepts %s',
      (flightNumber) => {
        expect(errorsFor({ ...valid, flightNumber })).toEqual([]);
      },
    );

    it.each(['DL12345', 'DELTA1234', '!!12', 'DL', 'D L 1 2 3 4 5'])(
      'rejects %s',
      (flightNumber) => {
        expect(errorsFor({ ...valid, flightNumber })).toEqual([
          { field: 'flightNumber', code: 'invalid' },
        ]);
      },
    );
  });

  describe('numOfGuests', () => {
    it.each([0, -1, 1.5, FLIGHT_INFO_LIMITS.guestsMax + 1])('rejects %s', (numOfGuests) => {
      expect(errorsFor({ ...valid, numOfGuests })).toHaveLength(1);
    });

    it('requires a JSON number rather than a numeric string', () => {
      expect(errorsFor({ ...valid, numOfGuests: '2' })).toEqual([
        { field: 'numOfGuests', code: 'invalid' },
      ]);
    });

    it('rejects non-finite numbers', () => {
      expect(errorsFor({ ...valid, numOfGuests: Number.NaN })).toHaveLength(1);
      expect(errorsFor({ ...valid, numOfGuests: Number.POSITIVE_INFINITY })).toHaveLength(1);
    });
  });

  describe('arrivalDate', () => {
    it('produces a value that converts to a JavaScript Date', () => {
      const result = validateFlightInfo(valid, NOW);
      expect(result.ok && !Number.isNaN(new Date(result.value.arrivalDate).getTime())).toBe(true);
    });

    it.each(['2027-02-30', '2027-13-01', '04/01/2027', '2027-4-1', 'tomorrow'])(
      'rejects malformed or impossible date %s',
      (arrivalDate) => {
        expect(errorsFor({ ...valid, arrivalDate })).toEqual([
          { field: 'arrivalDate', code: 'invalid' },
        ]);
      },
    );

    it('rejects dates that are already past in every timezone', () => {
      // At 15:00 UTC on Mar 10 it is 03:00 on Mar 10 in UTC-12, so Mar 9 is past everywhere.
      expect(errorsFor({ ...valid, arrivalDate: '2027-03-09' })).toEqual([
        { field: 'arrivalDate', code: 'out_of_range' },
      ]);
    });

    it('accepts today even when the traveler is in a timezone behind UTC', () => {
      // 02:00 UTC Mar 10 is still Mar 9 in the Americas.
      const earlyUtc = new Date(Date.UTC(2027, 2, 10, 2, 0, 0));
      expect(errorsFor({ ...valid, arrivalDate: '2027-03-09' }, earlyUtc)).toEqual([]);
    });

    it('rejects dates implausibly far in the future', () => {
      expect(errorsFor({ ...valid, arrivalDate: '2035-01-01' })).toEqual([
        { field: 'arrivalDate', code: 'out_of_range' },
      ]);
    });
  });

  describe('arrivalTime', () => {
    it.each(['24:00', '9:30', '12:60', '2:30 PM', ''])('rejects %s', (arrivalTime) => {
      expect(errorsFor({ ...valid, arrivalTime })).toHaveLength(1);
    });
  });

  describe('airline and comments', () => {
    it('rejects airline names that are too long or contain control characters', () => {
      expect(
        errorsFor({ ...valid, airline: 'A'.repeat(FLIGHT_INFO_LIMITS.airlineMaxLength + 1) }),
      ).toEqual([{ field: 'airline', code: 'too_long' }]);
      expect(errorsFor({ ...valid, airline: 'Delta\u0000Air' })).toEqual([
        { field: 'airline', code: 'invalid' },
      ]);
    });

    it('rejects comments that exceed the documented maximum length', () => {
      const comments = 'x'.repeat(FLIGHT_INFO_LIMITS.commentsMaxLength + 1);
      expect(errorsFor({ ...valid, comments })).toEqual([{ field: 'comments', code: 'too_long' }]);
    });

    it('rejects non-string comments', () => {
      expect(errorsFor({ ...valid, comments: { text: 'hi' } })).toEqual([
        { field: 'comments', code: 'invalid' },
      ]);
    });
  });
});

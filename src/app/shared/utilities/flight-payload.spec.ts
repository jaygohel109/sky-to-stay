import type { FlightDetailsFormValue } from '../../core/models/flight-info.models';
import { normalizeFlightNumber, toFlightInfoPayload } from './flight-payload';

const formValue: FlightDetailsFormValue = {
  airline: '  Delta   Air Lines ',
  flightNumber: ' dl 1234 ',
  arrivalDate: '2027-04-01',
  arrivalTime: '14:30',
  numOfGuests: 2,
  comments: '',
};

describe('toFlightInfoPayload', () => {
  it('produces exactly the API contract properties with normalized values', () => {
    const payload = toFlightInfoPayload(formValue);
    expect(payload).toEqual({
      airline: 'Delta Air Lines',
      arrivalDate: '2027-04-01',
      arrivalTime: '14:30',
      flightNumber: 'DL1234',
      numOfGuests: 2,
    });
    expect(Object.keys(payload).sort()).toEqual(
      ['airline', 'arrivalDate', 'arrivalTime', 'flightNumber', 'numOfGuests'].sort(),
    );
  });

  it('sends numOfGuests as a number', () => {
    expect(typeof toFlightInfoPayload(formValue).numOfGuests).toBe('number');
  });

  it('produces an arrivalDate that converts to a valid JavaScript Date', () => {
    const { arrivalDate } = toFlightInfoPayload(formValue);
    expect(Number.isNaN(new Date(arrivalDate).getTime())).toBe(false);
  });

  it('omits comments when blank and forwards them (trimmed) when entered', () => {
    expect('comments' in toFlightInfoPayload({ ...formValue, comments: '   ' })).toBe(false);
    expect(
      toFlightInfoPayload({ ...formValue, comments: '  Late check-in, please.\r\n' }).comments,
    ).toBe('Late check-in, please.');
  });

  it('normalizes HH:mm:ss times to HH:mm', () => {
    expect(toFlightInfoPayload({ ...formValue, arrivalTime: '07:05:00' }).arrivalTime).toBe(
      '07:05',
    );
  });

  it('refuses to build a payload without a guest count', () => {
    expect(() => toFlightInfoPayload({ ...formValue, numOfGuests: null })).toThrow();
  });
});

describe('normalizeFlightNumber', () => {
  it('removes spaces and hyphens and uppercases', () => {
    expect(normalizeFlightNumber(' b6-123 ')).toBe('B6123');
  });
});

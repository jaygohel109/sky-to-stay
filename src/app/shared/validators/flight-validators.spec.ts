import { FormControl } from '@angular/forms';

import {
  airlineValidator,
  arrivalDateValidator,
  arrivalTimeValidator,
  flightNumberValidator,
  guestCountValidator,
  requiredText,
} from './flight-validators';

const errorsOf = (validator: (c: FormControl) => unknown, value: unknown) =>
  validator(new FormControl(value));

describe('flight validators', () => {
  describe('requiredText', () => {
    it('treats whitespace-only text as missing', () => {
      expect(errorsOf(requiredText, '   ')).toEqual({ required: true });
      expect(errorsOf(requiredText, 'Delta')).toBeNull();
    });
  });

  describe('airlineValidator', () => {
    it('accepts listed and manually entered airline names', () => {
      expect(errorsOf(airlineValidator, 'Delta Air Lines')).toBeNull();
      expect(errorsOf(airlineValidator, 'Some Regional Carrier')).toBeNull();
    });

    it('rejects single characters and overly long names', () => {
      expect(errorsOf(airlineValidator, 'D')).toEqual({ airlineTooShort: true });
      expect(errorsOf(airlineValidator, 'A'.repeat(81))).toEqual({ airlineTooLong: true });
    });
  });

  describe('flightNumberValidator', () => {
    it.each(['DL1234', 'dl 1234', 'B6123', 'U21234', 'DAL123', '1234', 'BA249A'])(
      'accepts %j',
      (value) => {
        expect(errorsOf(flightNumberValidator, value)).toBeNull();
      },
    );

    it.each(['DL12345', 'DELTA1', 'D', '!!!'])('rejects %j', (value) => {
      expect(errorsOf(flightNumberValidator, value)).toEqual({ flightNumber: true });
    });
  });

  describe('arrivalDateValidator', () => {
    // 11:30 PM local time on March 10, 2027.
    const validate = arrivalDateValidator(() => new Date(2027, 2, 10, 23, 30));

    it('accepts today and future dates based on the local calendar', () => {
      expect(errorsOf(validate, '2027-03-10')).toBeNull();
      expect(errorsOf(validate, '2027-12-25')).toBeNull();
    });

    it('rejects past, impossible and far-future dates', () => {
      expect(errorsOf(validate, '2027-03-09')).toEqual({ pastDate: true });
      expect(errorsOf(validate, '2027-02-30')).toEqual({ invalidDate: true });
      expect(errorsOf(validate, '2029-03-11')).toEqual({ tooFarAhead: true });
    });

    it('leaves empty values to the required validator', () => {
      expect(errorsOf(validate, '')).toBeNull();
    });
  });

  describe('arrivalTimeValidator', () => {
    it('accepts 24-hour times and rejects malformed ones', () => {
      expect(errorsOf(arrivalTimeValidator, '18:45')).toBeNull();
      expect(errorsOf(arrivalTimeValidator, '25:00')).toEqual({ invalidTime: true });
    });
  });

  describe('guestCountValidator', () => {
    it('accepts whole numbers from 1 to 20', () => {
      expect(errorsOf(guestCountValidator, 1)).toBeNull();
      expect(errorsOf(guestCountValidator, 20)).toBeNull();
    });

    it.each([
      [null, { required: true }],
      [0, { minGuests: true }],
      [-2, { minGuests: true }],
      [1.5, { wholeNumber: true }],
      [21, { maxGuests: true }],
      ['3', { wholeNumber: true }],
    ])('rejects %j', (value, expected) => {
      expect(errorsOf(guestCountValidator, value)).toEqual(expected);
    });
  });
});

import {
  addYears,
  countdownLabel,
  daysUntil,
  formatArrivalDate,
  formatArrivalTime,
  formatShortDate,
  normalizeTime,
  parseIsoDate,
  toIsoDate,
} from './date-time';

describe('date-time utilities', () => {
  describe('toIsoDate', () => {
    it('uses the local calendar date, even late in the evening', () => {
      // toISOString() would report the next day for this instant in any timezone west of UTC.
      expect(toIsoDate(new Date(2027, 0, 31, 23, 45))).toBe('2027-01-31');
      expect(toIsoDate(new Date(2027, 11, 1, 0, 5))).toBe('2027-12-01');
    });
  });

  describe('parseIsoDate', () => {
    it('parses valid dates as local midnight', () => {
      const date = parseIsoDate('2027-04-01');
      expect(date?.getFullYear()).toBe(2027);
      expect(date?.getMonth()).toBe(3);
      expect(date?.getDate()).toBe(1);
      expect(date?.getHours()).toBe(0);
    });

    it.each(['2027-02-30', '2027-13-01', '2027-4-1', '04/01/2027', ''])('rejects %j', (value) => {
      expect(parseIsoDate(value)).toBeNull();
    });
  });

  describe('addYears', () => {
    it('adds whole years and clamps leap days', () => {
      expect(addYears('2027-03-10', 2)).toBe('2029-03-10');
      expect(addYears('2028-02-29', 1)).toBe('2029-02-28');
    });
  });

  describe('normalizeTime', () => {
    it('accepts HH:mm and HH:mm:ss and returns HH:mm', () => {
      expect(normalizeTime('09:05')).toBe('09:05');
      expect(normalizeTime('23:59:30')).toBe('23:59');
    });

    it.each(['24:00', '9:05', '12:60', '2:30 PM', 'noon'])('rejects %j', (value) => {
      expect(normalizeTime(value)).toBeNull();
    });
  });

  describe('formatting', () => {
    it('formats arrival dates without timezone drift', () => {
      expect(formatArrivalDate('2027-04-01')).toBe('Thursday, April 1, 2027');
    });

    it('formats 24-hour times for display', () => {
      expect(formatArrivalTime('14:30')).toBe('2:30 PM');
      expect(formatArrivalTime('00:15')).toBe('12:15 AM');
    });
  });

  describe('daysUntil', () => {
    const lateEvening = new Date(2027, 2, 13, 23, 30);

    it('counts calendar days from the local date, ignoring the time of day', () => {
      expect(daysUntil('2027-03-13', lateEvening)).toBe(0);
      expect(daysUntil('2027-03-14', lateEvening)).toBe(1);
      expect(daysUntil('2027-04-13', lateEvening)).toBe(31);
    });

    it('stays whole across a daylight-saving change', () => {
      // US clocks spring forward on 2027-03-14, making that local day 23 hours long.
      expect(daysUntil('2027-03-20', new Date(2027, 2, 10))).toBe(10);
    });

    it.each(['2027-03-12', 'not-a-date', ''])('returns null for %j', (value) => {
      expect(daysUntil(value, lateEvening)).toBeNull();
    });
  });

  describe('countdownLabel', () => {
    it('uses friendly copy for today, tomorrow and later days', () => {
      expect(countdownLabel(0)).toBe('Your vacation starts today!');
      expect(countdownLabel(1)).toBe('Your vacation starts tomorrow!');
      expect(countdownLabel(42)).toBe('Your vacation starts in 42 days');
      expect(countdownLabel(1200)).toBe('Your vacation starts in 1,200 days');
    });
  });

  it('formats short dates for compact displays', () => {
    expect(formatShortDate('2027-04-01')).toBe('Thu, Apr 1');
  });
});

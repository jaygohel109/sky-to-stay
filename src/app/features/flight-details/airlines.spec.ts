import { AIRLINES, canonicalAirlineName, searchAirlines } from './airlines';

describe('airline search', () => {
  it('ranks exact IATA code matches first', () => {
    expect(searchAirlines('dl')[0].name).toBe('Delta Air Lines');
    expect(searchAirlines('B6')[0].name).toBe('JetBlue');
  });

  it('matches name prefixes before substrings', () => {
    const names = searchAirlines('air', AIRLINES.length).map((airline) => airline.name);
    expect(names.indexOf('Air Canada')).toBeLessThan(names.indexOf('Edelweiss Air'));
  });

  it('ignores case and accents', () => {
    expect(searchAirlines('aeromexico')[0].name).toBe('Aeroméxico');
  });

  it('returns nothing for unknown airlines so manual entry is used', () => {
    expect(searchAirlines('Zzyzx Air Taxi')).toEqual([]);
  });

  it('limits the number of suggestions', () => {
    expect(searchAirlines('', 5)).toHaveLength(5);
  });

  it('has unique airline codes', () => {
    expect(new Set(AIRLINES.map((a) => a.code)).size).toBe(AIRLINES.length);
  });

  it('snaps exact name matches to canonical spelling only', () => {
    expect(canonicalAirlineName('  delta air lines ')).toBe('Delta Air Lines');
    expect(canonicalAirlineName('Delta')).toBeNull();
  });
});

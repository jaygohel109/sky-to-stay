import { DEFAULT_SKY_HOUR, hourFromTime, mixHex, skyAt } from './sky';

describe('sky model', () => {
  it('parses arrival times into fractional hours', () => {
    expect(hourFromTime('00:00')).toBe(0);
    expect(hourFromTime('18:30')).toBe(18.5);
    expect(hourFromTime('23:45')).toBe(23.75);
    expect(hourFromTime('')).toBeNull();
    expect(hourFromTime('7:30')).toBeNull();
  });

  it('interpolates hex colors', () => {
    expect(mixHex('#000000', '#ffffff', 0)).toBe('#000000');
    expect(mixHex('#000000', '#ffffff', 1)).toBe('#ffffff');
    expect(mixHex('#000000', '#ff8000', 0.5)).toBe('#804000');
  });

  it.each([
    [2, 'night'],
    [6.25, 'dawn'],
    [9, 'morning'],
    [13, 'afternoon'],
    [18.5, 'golden'],
    [20, 'twilight'],
    [22, 'night'],
  ])('labels %d:00 as %s', (hour, phase) => {
    expect(skyAt(hour).phase).toBe(phase);
  });

  it('shows the sun high at midday with no stars', () => {
    const noon = skyAt(12.75);
    expect(noon.sun).not.toBeNull();
    expect(noon.moon).toBeNull();
    expect(noon.starOpacity).toBe(0);
    // Midway between sunrise and sunset the sun is at its highest point (smallest y).
    expect(noon.sun!.y).toBeLessThan(skyAt(8).sun!.y);
    expect(noon.sun!.y).toBeLessThan(skyAt(18).sun!.y);
  });

  it('shows the moon and full starlight late at night', () => {
    const night = skyAt(23);
    expect(night.sun).toBeNull();
    expect(night.moon).not.toBeNull();
    expect(night.starOpacity).toBe(1);
  });

  it('fades stars in during twilight', () => {
    const opacity = skyAt(20.25).starOpacity;
    expect(opacity).toBeGreaterThan(0);
    expect(opacity).toBeLessThan(1);
  });

  it('wraps around midnight with matching colors', () => {
    expect(skyAt(0).skyTop).toBe(skyAt(24).skyTop);
    expect(skyAt(23.99).skyTop).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('defaults to a golden-hour sky', () => {
    expect(skyAt(DEFAULT_SKY_HOUR).phase).toBe('golden');
  });
});

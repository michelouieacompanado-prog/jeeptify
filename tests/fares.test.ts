import { describe, it, expect } from 'vitest';
import {
  getRouteFareEntry,
  getRouteFlatFare,
  sumTripLegFares,
  ROUTE_FARES,
} from '../src/lib/fares';

describe('Flat fares per route', () => {
  it('returns flat fare entry for 1B (Ditucalan) across all passenger types', () => {
    const entry = getRouteFareEntry('1B', ROUTE_FARES);
    expect(entry).toEqual({ regular: 35, student: 30, senior: 30, pwd: 30 });
    expect(getRouteFlatFare('1B', 'regular')).toBe(35);
    expect(getRouteFlatFare('1B', 'student')).toBe(30);
    expect(getRouteFlatFare('1B', 'senior')).toBe(30);
    expect(getRouteFlatFare('1B', 'pwd')).toBe(30);
  });

  it('returns flat fare for 6C and 7A across all passenger types', () => {
    for (const code of ['1N', '5A', '6B', '6C', '7A']) {
      expect(getRouteFlatFare(code, 'regular')).toBe(15);
      expect(getRouteFlatFare(code, 'student')).toBe(13);
      expect(getRouteFlatFare(code, 'senior')).toBe(13);
      expect(getRouteFlatFare(code, 'pwd')).toBe(13);
    }
  });

  it('sums flat fares over a 2-leg and a 3-leg trip', () => {
    expect(sumTripLegFares(['6C', '7A'], 'regular')).toBe(30);
    expect(sumTripLegFares(['6C', '7A'], 'student')).toBe(26);
    expect(sumTripLegFares(['1B', '6C', '7A'], 'regular')).toBe(65);
    expect(sumTripLegFares(['1B', '6C', '7A'], 'pwd')).toBe(56);
  });

  it('returns null when a route has no fare entry (never guesses)', () => {
    expect(getRouteFareEntry('99Z')).toBeNull();
    expect(getRouteFlatFare('99Z', 'regular')).toBeNull();
    expect(sumTripLegFares(['6C', '99Z'], 'regular')).toBeNull();
  });
});

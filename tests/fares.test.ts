import { describe, it, expect } from 'vitest';
import { calculateFare, FARE_CONFIG } from '../src/lib/fares';

describe('Fare calculation', () => {
  it('applies base fare within base distance', () => {
    const result = calculateFare(2.5, null, FARE_CONFIG);
    expect(result.regular).toBe(13.0);
    expect(result.isEstimated).toBe(true);
    expect(result.student).toBe(10.5); // 13 * 0.8 = 10.4, rounded up to 10.50
    expect(result.senior).toBe(10.5);
  });

  it('calculates incremental fare beyond base distance with ceil_0.50 rounding', () => {
    // base_distance = 4.0 km, distance = 6.0 km -> 2.0 extra km * 1.80/km = 3.60 extra
    // 3.60 rounded up to next 0.50 is 4.00
    // Total regular = 13.00 + 4.00 = 17.00
    const result = calculateFare(6.0, null, FARE_CONFIG);
    expect(result.regular).toBe(17.0);
    // Student: 17.0 * 0.8 = 13.6 -> ceil_0.50 -> 14.00
    expect(result.student).toBe(14.0);
  });

  it('uses observed fare when available and flags as reported', () => {
    const observed = {
      regular: 15.0,
      student: 12.0,
      date: '2026-11-15',
    };
    const result = calculateFare(4.0, observed, FARE_CONFIG);
    expect(result.regular).toBe(15.0);
    expect(result.student).toBe(12.0);
    expect(result.isObserved).toBe(true);
    expect(result.isEstimated).toBe(false);
    expect(result.observedDate).toBe('2026-11-15');
  });
});

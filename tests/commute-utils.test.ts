import { describe, it, expect } from 'vitest';
import { computeCommuteStats, RecentTrip } from '../src/lib/storage';
import { findNearbyRoutes } from '../src/lib/nearby';
import { ILIGAN_LANDMARKS, searchLocalLandmarks } from '../src/lib/landmarks';
import { estimateTripEta } from '../src/lib/eta';
import type { Route } from '../src/lib/types';

function makeSimpleRoute(code: string, lat: number): Route {
  return {
    code,
    name: `Route ${code}`,
    filename: `(${code}) Route ${code}.geojson`,
    coordinates: [
      [124.24, lat],
      [124.25, lat],
    ],
    lengthKm: 1.1,
    twoWay: true,
    group: '1',
    color: '#0A84FF',
    zone: 'Iligan City',
    terminals: null,
    status: 'operating',
    source: 'test',
    verified: true,
    lastVerified: null,
    fareRuleId: 'default',
    observedFare: null,
    landmarks: [],
    notes: null,
  };
}

describe('Commute stats, nearby routes & landmarks', () => {
  it('computes commute stats accurately from saved recent trips', () => {
    const trips: RecentTrip[] = [
      {
        id: '1',
        origin: [124.25, 8.22],
        originLabel: 'City Hall',
        destination: [124.24, 8.24],
        destinationLabel: 'MSU-IIT',
        timestamp: 1,
        routeCodes: ['6C', '7A'],
        estimatedFare: 30,
      },
      {
        id: '2',
        origin: [124.25, 8.22],
        originLabel: 'City Hall',
        destination: [124.24, 8.23],
        destinationLabel: 'Plaza',
        timestamp: 2,
        routeCodes: ['6C'],
        estimatedFare: 15,
      },
    ];

    const stats = computeCommuteStats(trips);
    expect(stats.totalTrips).toBe(2);
    expect(stats.averageFare).toBe(22.5);
    expect(stats.estimatedWeeklySpend).toBe(225);
    expect(stats.topRoutes[0]).toEqual({ code: '6C', count: 2 });
    expect(stats.topRoutes[1]).toEqual({ code: '7A', count: 1 });
  });

  it('handles empty recent trips cleanly', () => {
    const stats = computeCommuteStats([]);
    expect(stats.totalTrips).toBe(0);
    expect(stats.averageFare).toBeNull();
    expect(stats.estimatedWeeklySpend).toBeNull();
    expect(stats.topRoutes).toEqual([]);
  });

  it('finds nearby routes sorted by distance within radius', () => {
    const nearRoute = makeSimpleRoute('NEAR', 8.2205); // ~55 m north
    const midRoute = makeSimpleRoute('MID', 8.222); // ~220 m north
    const farRoute = makeSimpleRoute('FAR', 8.23); // > 1 km north

    const matches = findNearbyRoutes(
      [124.245, 8.22],
      [farRoute, midRoute, nearRoute],
      300
    );
    expect(matches.map((m) => m.route.code)).toEqual(['NEAR', 'MID']);
    expect(matches[0].distanceMeters).toBeLessThan(matches[1].distanceMeters);
  });

  it('matches local Iligan landmarks cleanly and covers all categories', () => {
    const msu = searchLocalLandmarks('msu');
    expect(msu.length).toBeGreaterThan(0);
    expect(msu[0].name).toContain('MSU-IIT');
    expect(searchLocalLandmarks('x')).toEqual([]);

    const categories = new Set(ILIGAN_LANDMARKS.map((l) => l.category));
    expect(categories.has('mall')).toBe(true);
    expect(categories.has('school')).toBe(true);
    expect(categories.has('hospital')).toBe(true);
    expect(categories.has('civic')).toBe(true);
  });

  it('estimates realistic ETA range for direct and multi-leg trips', () => {
    const direct = estimateTripEta(3.0, 200, 1);
    expect(direct.minMinutes).toBeGreaterThanOrEqual(8);
    expect(direct.maxMinutes).toBeGreaterThan(direct.minMinutes);
    expect(direct.label).toContain('min');

    const twoLeg = estimateTripEta(4.5, 350, 2);
    expect(twoLeg.minMinutes).toBeGreaterThan(direct.minMinutes);
  });
});

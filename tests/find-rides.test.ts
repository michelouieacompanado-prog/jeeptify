import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, it, expect, afterEach } from 'vitest';
import {
  findTrips,
  precomputeTransferGraph,
  WALK_THRESHOLD_M,
} from '../src/lib/find-rides';
import { calculateFare, FARE_CONFIG } from '../src/lib/fares';
import { loadAllRoutes } from '../src/lib/routes-loader';
import { calculateLineLengthKm } from '../src/lib/geo';
import type { Route, LngLat } from '../src/lib/types';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jeeptify-p5-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
  }
});

function makeRoute(
  code: string,
  coordinates: LngLat[],
  twoWay: boolean = true
): Route {
  return {
    code,
    name: `Route ${code}`,
    filename: `(${code}) Route ${code}.geojson`,
    coordinates,
    lengthKm: calculateLineLengthKm(coordinates),
    twoWay,
    group: code.replace(/[^\d]/g, '') || '1',
    color: '#0A84FF',
    zone: 'Iligan City',
    terminals: ['Start', 'End'],
    status: 'operating',
    source: 'test',
    verified: true,
    lastVerified: null,
    fareRuleId: 'default',
    observedFare: null,
    notes: null,
  };
}

// Route R1: West -> East at lat 8.220 (approx 2.2 km)
const R1 = makeRoute('R1', [
  [124.240, 8.220],
  [124.250, 8.220],
  [124.260, 8.220],
]);

// Route R2: South -> North at lng 124.260, crossing R1 at (124.260, 8.220)
const R2 = makeRoute('R2', [
  [124.260, 8.210],
  [124.260, 8.220],
  [124.260, 8.230],
]);

// Route R3: West -> East at lat 8.230, crossing R2 at (124.260, 8.230)
const R3 = makeRoute('R3', [
  [124.260, 8.230],
  [124.270, 8.230],
  [124.280, 8.230],
]);

describe('Phase 5: Multi-Transfer Trip Search', () => {
  it('finds a direct trip with accurate ride distance', () => {
    const origin: LngLat = [124.242, 8.2203];
    const dest: LngLat = [124.258, 8.2203];
    const res = findTrips(origin, dest, [R1]);

    expect(res.status).toBe('ok');
    expect(res.trips.length).toBe(1);
    const trip = res.trips[0];
    expect(trip.transfers).toBe(0);
    expect(trip.legs.length).toBe(1);
    expect(trip.legs[0].routeCode).toBe('R1');
    // ~0.016 deg lon at 8.22 lat ≈ 1.76 km
    expect(trip.totalRideKm).toBeGreaterThan(1.5);
    expect(trip.totalRideKm).toBeLessThan(2.0);
  });

  it('finds a one-transfer trip where two routes cross', () => {
    const origin: LngLat = [124.242, 8.2202]; // on R1
    const dest: LngLat = [124.2602, 8.229]; // on R2
    const res = findTrips(origin, dest, [R1, R2]);

    expect(res.status).toBe('ok');
    expect(res.trips.length).toBeGreaterThanOrEqual(1);
    const trip = res.trips[0];
    expect(trip.transfers).toBe(1);
    expect(trip.legs.map((l) => l.routeCode)).toEqual(['R1', 'R2']);
    expect(trip.totalFare).toBe(trip.legs[0].fare + trip.legs[1].fare);
  });

  it('finds a two-transfer trip (3 jeeps) and never re-uses the same route twice', () => {
    const origin: LngLat = [124.242, 8.2202]; // on R1
    const dest: LngLat = [124.278, 8.2302]; // on R3
    const res = findTrips(origin, dest, [R1, R2, R3]);

    expect(res.status).toBe('ok');
    expect(res.trips.length).toBeGreaterThanOrEqual(1);
    const trip = res.trips[0];
    expect(trip.transfers).toBe(2);
    expect(trip.legs.map((l) => l.routeCode)).toEqual(['R1', 'R2', 'R3']);
    const codes = trip.legs.map((l) => l.routeCode);
    expect(new Set(codes).size).toBe(codes.length);
  });

  it('returns no_route when places are too far from any route', () => {
    const farOrigin: LngLat = [124.242, 8.260];
    const farDest: LngLat = [124.258, 8.260];
    const res = findTrips(farOrigin, farDest, [R1, R2, R3]);
    expect(res.status).toBe('no_route');
    expect(res.trips.length).toBe(0);
  });

  it('respects WALK_THRESHOLD_M (200 m): accepts just inside, rejects just outside', () => {
    // ~0.0016 deg lat ≈ 177m (inside 200m); ~0.0020 deg lat ≈ 221m (outside 200m)
    const insideOrigin: LngLat = [124.242, 8.220 + 0.0016];
    const outsideOrigin: LngLat = [124.242, 8.220 + 0.0021];
    const dest: LngLat = [124.258, 8.220];

    const resIn = findTrips(insideOrigin, dest, [R1]);
    expect(resIn.status).toBe('ok');
    expect(resIn.trips[0].legs[0].walkBeforeMeters).toBeLessThanOrEqual(
      WALK_THRESHOLD_M
    );

    const resOut = findTrips(outsideOrigin, dest, [R1]);
    expect(resOut.status).toBe('no_route');
  });

  it('respects one-way routes (allows forward, rejects backward)', () => {
    const oneWayR1 = makeRoute('OW1', R1.coordinates, false);
    const west: LngLat = [124.242, 8.2201];
    const east: LngLat = [124.258, 8.2201];

    expect(findTrips(west, east, [oneWayR1]).status).toBe('ok');
    expect(findTrips(east, west, [oneWayR1]).status).toBe('no_route');
  });

  it('ranks fewest transfers first, then total ride distance, and returns at most 3', () => {
    // Add an alternative slightly longer direct route R1B
    const R1B = makeRoute('R1B', [
      [124.240, 8.220],
      [124.250, 8.223], // detour north
      [124.260, 8.220],
    ]);
    // Add a 1-transfer path via R2
    const origin: LngLat = [124.242, 8.2201];
    const dest: LngLat = [124.258, 8.2201];

    const res = findTrips(origin, dest, [R1, R1B, R2]);
    expect(res.status).toBe('ok');
    expect(res.trips.length).toBeLessThanOrEqual(3);
    expect(res.trips[0].legs[0].routeCode).toBe('R1'); // shorter direct before detour R1B
    expect(res.trips[0].transfers).toBe(0);
  });

  it('produces one transfer candidate per overlapping stretch, not hundreds', () => {
    // Two routes sharing 10 vertices along the same road
    const sharedCoords: LngLat[] = Array.from({ length: 10 }, (_, idx) => [
      124.240 + idx * 0.001,
      8.220,
    ]);
    const rA = makeRoute('SA', sharedCoords);
    const rB = makeRoute('SB', sharedCoords);
    const graph = precomputeTransferGraph([rA, rB]);
    expect(graph.nodes.length).toBe(1);
  });

  it('computes fare correctly: base distance edge case, per-km after base, discounts, and leg sum', () => {
    // At base distance (4 km): base fare only
    const base = calculateFare(FARE_CONFIG.base_distance_km, null, FARE_CONFIG);
    expect(base.regular).toBe(FARE_CONFIG.base_fare);
    // 20% discount rounded up to 0.50
    const expectedDisc = Math.ceil(FARE_CONFIG.base_fare * 0.8 * 2) / 2;
    expect(base.student).toBe(expectedDisc);
    expect(base.senior).toBe(expectedDisc);
    expect(base.pwd).toBe(expectedDisc);

    // Beyond base distance (6 km = 4 + 2 km)
    const longer = calculateFare(FARE_CONFIG.base_distance_km + 2, null, FARE_CONFIG);
    expect(longer.regular).toBeGreaterThan(FARE_CONFIG.base_fare);

    // Sum over legs in a 1-transfer trip with student discount
    const origin: LngLat = [124.242, 8.2202];
    const dest: LngLat = [124.2602, 8.229];
    const res = findTrips(origin, dest, [R1, R2], { passengerType: 'student' });
    expect(res.status).toBe('ok');
    const trip = res.trips[0];
    expect(trip.totalFare).toBe(trip.legs[0].fare + trip.legs[1].fare);
    expect(trip.legs[0].fare).toBeLessThan(trip.legs[0].regularFare);
  });

  it('updates trip results automatically when a new route file is added without code changes', () => {
    const dir = makeTempDir();
    const metaFile = path.join(dir, 'meta.json');

    fs.writeFileSync(
      path.join(dir, '(7A) West - Center.geojson'),
      JSON.stringify({ type: 'LineString', coordinates: R1.coordinates })
    );

    const origin: LngLat = [124.242, 8.2202];
    const dest: LngLat = [124.2602, 8.229];

    // Before adding 7B, destination on R2 is unreachable
    const routesBefore = loadAllRoutes(dir, metaFile);
    expect(findTrips(origin, dest, routesBefore).status).toBe('no_route');

    // Drop a new GeoJSON file (7B) without any code change
    fs.writeFileSync(
      path.join(dir, '(7B) South - North.geojson'),
      JSON.stringify({ type: 'LineString', coordinates: R2.coordinates })
    );

    const routesAfter = loadAllRoutes(dir, metaFile);
    const resAfter = findTrips(origin, dest, routesAfter);
    expect(resAfter.status).toBe('ok');
    expect(resAfter.trips[0].legs.map((l) => l.routeCode)).toEqual(['7A', '7B']);
  });
});

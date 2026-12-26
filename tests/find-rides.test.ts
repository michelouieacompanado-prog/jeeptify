import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, it, expect, afterEach } from 'vitest';
import {
  findTrips,
  precomputeTransferGraph,
  ORIGIN_DEST_WALK_M,
  TRANSFER_WALK_M,
} from '../src/lib/find-rides';
import { loadAllRoutes } from '../src/lib/routes-loader';
import { calculateLineLengthKm } from '../src/lib/geo';
import type { RouteFaresTable } from '../src/lib/fares';
import type { Route, LngLat } from '../src/lib/types';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jeeptify-p6b-'));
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
    landmarks: [],
    notes: null,
  };
}

const TEST_FARES: RouteFaresTable = {
  R1: { regular: 15, student: 13, senior: 13, pwd: 13 },
  R2: { regular: 15, student: 13, senior: 13, pwd: 13 },
  R3: { regular: 35, student: 30, senior: 30, pwd: 30 },
  R1B: { regular: 15, student: 13, senior: 13, pwd: 13 },
  T350A: { regular: 15, student: 13, senior: 13, pwd: 13 },
  T350B: { regular: 15, student: 13, senior: 13, pwd: 13 },
  T450A: { regular: 15, student: 13, senior: 13, pwd: 13 },
  T450B: { regular: 15, student: 13, senior: 13, pwd: 13 },
};

// Route R1: West -> East at lat 8.220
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

describe('Phase 6B: Transfer Search & Flat Fares', () => {
  it('finds a direct trip with flat fare', () => {
    const origin: LngLat = [124.242, 8.2203];
    const dest: LngLat = [124.258, 8.2203];
    const res = findTrips(origin, dest, [R1], { faresTable: TEST_FARES });

    expect(res.status).toBe('ok');
    expect(res.trips[0].transfers).toBe(0);
    expect(res.trips[0].totalFare).toBe(15);
  });

  it('finds a one-transfer trip and sums flat fares for each passenger type', () => {
    const origin: LngLat = [124.242, 8.2202];
    const dest: LngLat = [124.2602, 8.229];

    const reg = findTrips(origin, dest, [R1, R2], {
      passengerType: 'regular',
      faresTable: TEST_FARES,
    });
    expect(reg.status).toBe('ok');
    expect(reg.trips[0].totalFare).toBe(30); // 15 + 15

    const stu = findTrips(origin, dest, [R1, R2], {
      passengerType: 'student',
      faresTable: TEST_FARES,
    });
    expect(stu.trips[0].totalFare).toBe(26); // 13 + 13
  });

  it('finds a two-transfer trip (3 jeeps), sums flat fares, and never re-uses a route', () => {
    const origin: LngLat = [124.242, 8.2202];
    const dest: LngLat = [124.278, 8.2302];
    const res = findTrips(origin, dest, [R1, R2, R3], {
      passengerType: 'regular',
      faresTable: TEST_FARES,
    });

    expect(res.status).toBe('ok');
    const trip = res.trips[0];
    expect(trip.transfers).toBe(2);
    expect(trip.legs.map((l) => l.routeCode)).toEqual(['R1', 'R2', 'R3']);
    expect(trip.totalFare).toBe(65); // 15 + 15 + 35
    expect(new Set(trip.legs.map((l) => l.routeCode)).size).toBe(3);
  });

  it('returns null totalFare when a route has no fare entry (never guesses)', () => {
    const noFareRoute = makeRoute('NF1', R1.coordinates);
    const res = findTrips([124.242, 8.2202], [124.258, 8.2202], [noFareRoute], {
      faresTable: TEST_FARES,
    });
    expect(res.status).toBe('ok');
    expect(res.trips[0].totalFare).toBeNull();
    expect(res.trips[0].legs[0].fare).toBeNull();
  });

  it('finds a transfer when two routes are 350 m apart (<= TRANSFER_WALK_M 400 m)', () => {
    // 0.00315 deg lat ≈ 350 m
    const T350A = makeRoute('T350A', [
      [124.240, 8.220],
      [124.250, 8.220],
    ]);
    const T350B = makeRoute('T350B', [
      [124.250, 8.220 + 0.00315],
      [124.260, 8.220 + 0.00315],
    ]);

    const res = findTrips(
      [124.242, 8.220],
      [124.258, 8.220 + 0.00315],
      [T350A, T350B],
      { faresTable: TEST_FARES }
    );
    expect(TRANSFER_WALK_M).toBe(400);
    expect(res.status).toBe('ok');
    expect(res.trips[0].transfers).toBe(1);
    expect(res.trips[0].legs[1].walkBeforeMeters).toBeGreaterThan(300);
    expect(res.trips[0].legs[1].walkBeforeMeters).toBeLessThanOrEqual(400);
  });

  it('does NOT find a transfer when two routes are 450 m apart (> TRANSFER_WALK_M 400 m)', () => {
    // 0.00405 deg lat ≈ 450 m
    const T450A = makeRoute('T450A', [
      [124.240, 8.220],
      [124.250, 8.220],
    ]);
    const T450B = makeRoute('T450B', [
      [124.250, 8.220 + 0.00405],
      [124.260, 8.220 + 0.00405],
    ]);

    const res = findTrips(
      [124.242, 8.220],
      [124.258, 8.220 + 0.00405],
      [T450A, T450B],
      { faresTable: TEST_FARES }
    );
    expect(res.status).toBe('no_route');
    expect(res.trips.length).toBe(0);
  });

  it('respects ORIGIN_DEST_WALK_M (300 m) and reports which endpoint has no route', () => {
    const farOrigin: LngLat = [124.242, 8.260];
    const onRouteDest: LngLat = [124.258, 8.220];

    expect(ORIGIN_DEST_WALK_M).toBe(300);
    expect(findTrips(farOrigin, onRouteDest, [R1]).status).toBe('no_origin_route');
    expect(findTrips(onRouteDest, farOrigin, [R1]).status).toBe('no_dest_route');
    expect(findTrips(farOrigin, [124.258, 8.260], [R1]).status).toBe('no_both_route');
  });

  it('respects one-way routes', () => {
    const oneWayR1 = makeRoute('OW1', R1.coordinates, false);
    expect(findTrips([124.242, 8.2201], [124.258, 8.2201], [oneWayR1]).status).toBe('ok');
    expect(findTrips([124.258, 8.2201], [124.242, 8.2201], [oneWayR1]).status).toBe('no_route');
  });

  it('produces one transfer candidate per overlapping stretch, not hundreds', () => {
    const sharedCoords: LngLat[] = Array.from({ length: 10 }, (_, idx) => [
      124.240 + idx * 0.001,
      8.220,
    ]);
    const graph = precomputeTransferGraph([
      makeRoute('SA', sharedCoords),
      makeRoute('SB', sharedCoords),
    ]);
    expect(graph.nodes.length).toBe(1);
  });

  it('updates trip results automatically when a new route file is added', () => {
    const dir = makeTempDir();
    const metaFile = path.join(dir, 'meta.json');

    fs.writeFileSync(
      path.join(dir, '(7A) West - Center.geojson'),
      JSON.stringify({ type: 'LineString', coordinates: R1.coordinates })
    );

    const origin: LngLat = [124.242, 8.2202];
    const dest: LngLat = [124.2602, 8.229];

    const routesBefore = loadAllRoutes(dir, metaFile);
    expect(findTrips(origin, dest, routesBefore).status).toBe('no_dest_route');

    fs.writeFileSync(
      path.join(dir, '(7B) South - North.geojson'),
      JSON.stringify({ type: 'LineString', coordinates: R2.coordinates })
    );

    const routesAfter = loadAllRoutes(dir, metaFile);
    const resAfter = findTrips(origin, dest, routesAfter);
    expect(resAfter.status).toBe('ok');
    expect(resAfter.trips[0].legs.map((l) => l.routeCode)).toEqual(['7A', '7B']);
  });

  it('supports sorting by lowest fare or least walking', () => {
    const expensiveNear = makeRoute('EXP', [
      [124.240, 8.220],
      [124.260, 8.220],
    ]);
    const cheapSlightlyFurther = makeRoute('CHP', [
      [124.240, 8.2212], // ~133 m north
      [124.260, 8.2212],
    ]);
    const fares: RouteFaresTable = {
      EXP: { regular: 35, student: 30, senior: 30, pwd: 30 },
      CHP: { regular: 15, student: 13, senior: 13, pwd: 13 },
    };

    const byFare = findTrips(
      [124.242, 8.2201],
      [124.258, 8.2201],
      [expensiveNear, cheapSlightlyFurther],
      { faresTable: fares, sortBy: 'fare' }
    );
    expect(byFare.trips[0].legs[0].routeCode).toBe('CHP');

    const byWalk = findTrips(
      [124.242, 8.2201],
      [124.258, 8.2201],
      [expensiveNear, cheapSlightlyFurther],
      { faresTable: fares, sortBy: 'walk' }
    );
    expect(byWalk.trips[0].legs[0].routeCode).toBe('EXP');
  });
});

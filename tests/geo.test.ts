import { describe, it, expect } from 'vitest';
import {
  haversineDistanceMeters,
  calculateLineLengthKm,
  projectPointToSegment,
  projectPointToLine,
  findAllPointProjections,
  getPointAtDistanceKm,
} from '../src/lib/geo';
import { LngLat } from '../src/lib/types';

describe('Geo utilities', () => {
  it('calculates accurate haversine distance between two known coordinates', () => {
    // Iligan City Plaza to MSU-IIT
    const plaza: LngLat = [124.2415, 8.2285];
    const msuIit: LngLat = [124.2438, 8.2413];
    const distMeters = haversineDistanceMeters(plaza, msuIit);
    // Approximately 1.4 km
    expect(distMeters).toBeGreaterThan(1300);
    expect(distMeters).toBeLessThan(1600);
  });

  it('calculates polyline length correctly', () => {
    const coords: LngLat[] = [
      [124.24, 8.22],
      [124.24, 8.23], // ~1.1 km north
      [124.25, 8.23], // ~1.1 km east
    ];
    const lengthKm = calculateLineLengthKm(coords);
    expect(lengthKm).toBeGreaterThan(2.0);
    expect(lengthKm).toBeLessThan(2.4);
  });

  it('projects a point orthogonally onto a segment', () => {
    const a: LngLat = [124.24, 8.22];
    const b: LngLat = [124.26, 8.22]; // perfectly horizontal segment
    const point: LngLat = [124.25, 8.23]; // point north of the midpoint

    const { projected, distanceMeters, t } = projectPointToSegment(point, a, b);
    expect(t).toBeCloseTo(0.5, 2);
    expect(projected[0]).toBeCloseTo(124.25, 4);
    expect(projected[1]).toBeCloseTo(8.22, 4);
    expect(distanceMeters).toBeGreaterThan(1000);
  });

  it('correctly handles self-overlapping lines without breaking', () => {
    // Route goes along street from A -> B, then turns around and returns along same street B -> A
    // Node A (124.240, 8.220), Node B (124.260, 8.220)
    const selfOverlappingLine: LngLat[] = [
      [124.240, 8.220], // 0: Start A (outbound)
      [124.250, 8.220], // 1: Midpoint (outbound)
      [124.260, 8.220], // 2: End B (turnaround)
      [124.250, 8.220], // 3: Midpoint (inbound)
      [124.240, 8.220], // 4: Return A (finish)
    ];

    // A passenger waiting near the midpoint
    const passengerLoc: LngLat = [124.250, 8.2205]; // ~55m north of midpoint

    // findAllPointProjections must find candidate projections on BOTH outbound and inbound legs
    const projections = findAllPointProjections(passengerLoc, selfOverlappingLine, 300);
    expect(projections.length).toBeGreaterThanOrEqual(2);

    // Segment 0-1 (outbound) and segment 2-3 (inbound) both have valid projections
    const outbound = projections.find((p) => p.segmentIndex <= 1);
    const inbound = projections.find((p) => p.segmentIndex >= 2);

    expect(outbound).toBeDefined();
    expect(inbound).toBeDefined();

    // The distance along line for inbound should be strictly greater than outbound
    expect(inbound!.distanceAlongLineKm).toBeGreaterThan(outbound!.distanceAlongLineKm);
  });

  it('interpolates point at a given distance along a polyline', () => {
    const line: LngLat[] = [
      [124.24, 8.22],
      [124.26, 8.22],
    ];
    const totalKm = calculateLineLengthKm(line);

    const startPt = getPointAtDistanceKm(line, 0);
    const midPt = getPointAtDistanceKm(line, totalKm / 2);
    const endPt = getPointAtDistanceKm(line, totalKm);

    expect(startPt).toEqual([124.24, 8.22]);
    expect(midPt![0]).toBeCloseTo(124.25, 3);
    expect(midPt![1]).toBeCloseTo(8.22, 4);
    expect(endPt![0]).toBeCloseTo(124.26, 4);
  });
});

import { LngLat, PointProjection } from './types';

const EARTH_RADIUS_METERS = 6371008.8;

/**
 * Calculates great-circle distance between two points in meters using Haversine formula.
 */
export function haversineDistanceMeters(p1: LngLat, p2: LngLat): number {
  const [lng1, lat1] = p1;
  const [lng2, lat2] = p2;

  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;

  const rLat1 = (lat1 * Math.PI) / 180;
  const rLat2 = (lat2 * Math.PI) / 180;

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(rLat1) * Math.cos(rLat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_METERS * c;
}

export function haversineDistanceKm(p1: LngLat, p2: LngLat): number {
  return haversineDistanceMeters(p1, p2) / 1000;
}

/**
 * Computes total length of an ordered polyline in kilometers.
 */
export function calculateLineLengthKm(coords: LngLat[]): number {
  if (coords.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    total += haversineDistanceKm(coords[i], coords[i + 1]);
  }
  return Number(total.toFixed(3));
}

/**
 * Projects a point onto a line segment [a, b].
 * Uses equirectangular planar approximation appropriate for local urban segments (< 1 km).
 */
export function projectPointToSegment(
  p: LngLat,
  a: LngLat,
  b: LngLat
): { projected: LngLat; distanceMeters: number; t: number } {
  const [px, py] = p;
  const [ax, ay] = a;
  const [bx, by] = b;

  const avgLatRad = (((ay + by) / 2) * Math.PI) / 180;
  const cosLat = Math.cos(avgLatRad);

  // Convert degrees to meters offset
  const dxMeters = (bx - ax) * 111320 * cosLat;
  const dyMeters = (by - ay) * 110540;
  const segLenSq = dxMeters * dxMeters + dyMeters * dyMeters;

  if (segLenSq === 0) {
    const dist = haversineDistanceMeters(p, a);
    return { projected: [ax, ay], distanceMeters: dist, t: 0 };
  }

  const pAxMeters = (px - ax) * 111320 * cosLat;
  const pAyMeters = (py - ay) * 110540;

  // Dot product to find projection parameter t
  let t = (pAxMeters * dxMeters + pAyMeters * dyMeters) / segLenSq;
  t = Math.max(0, Math.min(1, t));

  const projLng = ax + t * (bx - ax);
  const projLat = ay + t * (by - ay);
  const projected: LngLat = [projLng, projLat];

  const distanceMeters = haversineDistanceMeters(p, projected);
  return { projected, distanceMeters, t };
}

/**
 * Finds all candidate projections of a point along a polyline within maxDistanceMeters.
 * Crucial for self-overlapping routes where a point may be close to both outbound and inbound legs.
 */
export function findAllPointProjections(
  point: LngLat,
  coords: LngLat[],
  maxDistanceMeters: number = 300
): PointProjection[] {
  if (coords.length < 2) return [];

  const candidates: PointProjection[] = [];
  let cumulativeDistanceKm = 0;

  for (let i = 0; i < coords.length - 1; i++) {
    const a = coords[i];
    const b = coords[i + 1];
    const segLenKm = haversineDistanceKm(a, b);

    const { projected, distanceMeters, t } = projectPointToSegment(point, a, b);

    if (distanceMeters <= maxDistanceMeters) {
      const distanceAlongLineKm = cumulativeDistanceKm + t * segLenKm;
      candidates.push({
        projectedPoint: projected,
        distanceMeters,
        segmentIndex: i,
        fractionAlongSegment: t,
        distanceAlongLineKm,
      });
    }

    cumulativeDistanceKm += segLenKm;
  }

  return candidates;
}

/**
 * Finds the single closest projection of a point onto a polyline.
 */
export function projectPointToLine(point: LngLat, coords: LngLat[]): PointProjection | null {
  if (coords.length < 2) return null;

  let bestProjection: PointProjection | null = null;
  let minDistanceMeters = Infinity;

  let cumulativeDistanceKm = 0;

  for (let i = 0; i < coords.length - 1; i++) {
    const a = coords[i];
    const b = coords[i + 1];
    const segLenKm = haversineDistanceKm(a, b);

    const { projected, distanceMeters, t } = projectPointToSegment(point, a, b);

    if (distanceMeters < minDistanceMeters) {
      minDistanceMeters = distanceMeters;
      bestProjection = {
        projectedPoint: projected,
        distanceMeters,
        segmentIndex: i,
        fractionAlongSegment: t,
        distanceAlongLineKm: cumulativeDistanceKm + t * segLenKm,
      };
    }

    cumulativeDistanceKm += segLenKm;
  }

  return bestProjection;
}

/**
 * Slices polyline coordinates between two distances along the line (in km).
 */
export function sliceLineByDistance(
  coords: LngLat[],
  startKm: number,
  endKm: number
): LngLat[] {
  if (coords.length < 2 || startKm >= endKm) return [];

  const result: LngLat[] = [];
  let cumulativeKm = 0;

  for (let i = 0; i < coords.length - 1; i++) {
    const a = coords[i];
    const b = coords[i + 1];
    const segLenKm = haversineDistanceKm(a, b);
    const nextCumulativeKm = cumulativeKm + segLenKm;

    if (nextCumulativeKm >= startKm && cumulativeKm <= endKm) {
      // Add start interpolated point if needed
      if (result.length === 0 && startKm > cumulativeKm) {
        const t = (startKm - cumulativeKm) / segLenKm;
        result.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
      } else if (result.length === 0) {
        result.push(a);
      }

      // Add end interpolated point if this segment contains endKm
      if (endKm <= nextCumulativeKm) {
        const t = (endKm - cumulativeKm) / segLenKm;
        result.push([a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]);
        break;
      } else {
        result.push(b);
      }
    }

    cumulativeKm = nextCumulativeKm;
  }

  return result;
}

/**
 * Returns the interpolated [lng, lat] point at a specific cumulative distance (km) along a polyline.
 */
export function getPointAtDistanceKm(coords: LngLat[], targetKm: number): LngLat | null {
  if (coords.length === 0) return null;
  if (coords.length === 1 || targetKm <= 0) return coords[0];

  let cumulativeKm = 0;
  for (let i = 0; i < coords.length - 1; i++) {
    const a = coords[i];
    const b = coords[i + 1];
    const segLenKm = haversineDistanceKm(a, b);

    if (cumulativeKm + segLenKm >= targetKm) {
      if (segLenKm === 0) return b;
      const t = (targetKm - cumulativeKm) / segLenKm;
      return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
    }
    cumulativeKm += segLenKm;
  }

  return coords[coords.length - 1];
}

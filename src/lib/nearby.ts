import { LngLat, Route } from './types';
import { projectPointToLine } from './geo';

export const NEARBY_RADIUS_M = 300;

export interface NearbyRouteMatch {
  route: Route;
  distanceMeters: number;
  nearestPoint: LngLat;
}

/**
 * Finds all mapped jeepney routes passing within `radiusMeters` of a point,
 * sorted by walking distance ascending.
 */
export function findNearbyRoutes(
  point: LngLat,
  routes: Route[],
  radiusMeters: number = NEARBY_RADIUS_M
): NearbyRouteMatch[] {
  const matches: NearbyRouteMatch[] = [];
  for (const route of routes) {
    if (route.coordinates.length < 2) continue;
    const proj = projectPointToLine(point, route.coordinates);
    if (proj && proj.distanceMeters <= radiusMeters) {
      matches.push({
        route,
        distanceMeters: Math.round(proj.distanceMeters),
        nearestPoint: proj.projectedPoint,
      });
    }
  }
  matches.sort((a, b) => a.distanceMeters - b.distanceMeters);
  return matches;
}

import {
  Route,
  LngLat,
  PointProjection,
} from './types';
import {
  haversineDistanceMeters,
  projectPointToLine,
  sliceLineByDistance,
} from './geo';
import {
  getRouteFlatFare,
  PassengerCategory,
  ROUTE_FARES,
  RouteFaresTable,
} from './fares';
import { APP_CONFIG, getRouteColor } from './config';

/** Maximum walking distance (m) from origin to first jeep and from last jeep to destination */
export const ORIGIN_DEST_WALK_M = 300;

/** Maximum walking distance (m) when transferring between two jeeps */
export const TRANSFER_WALK_M = 400;

export const MAX_TRIP_RESULTS = 3;
export const MIN_RIDE_KM = 0.05;
export const TOO_CLOSE_METERS = 150;

export type PassengerType = PassengerCategory;

export interface RouteSnap {
  route: Route;
  projection: PointProjection;
  walkMeters: number;
}

export interface TransferNode {
  routeA: string;
  routeB: string;
  pointA: LngLat;
  pointB: LngLat;
  distKmA: number;
  distKmB: number;
  walkMeters: number;
}

export interface DirectedTransferEdge {
  fromRoute: string;
  toRoute: string;
  fromPoint: LngLat;
  toPoint: LngLat;
  fromDistKm: number;
  toDistKm: number;
  walkMeters: number;
}

export interface TransferGraph {
  nodes: TransferNode[];
  adjacency: Map<string, DirectedTransferEdge[]>;
}

export interface TripLeg {
  routeCode: string;
  routeName: string;
  routeColor: string;
  boardPoint: LngLat;
  alightPoint: LngLat;
  rideKm: number;
  /** Flat fare for the selected passenger type, or null if unavailable */
  fare: number | null;
  walkBeforeMeters: number;
  rideCoords: LngLat[];
}

export interface TripResult {
  id: string;
  transfers: number;
  legs: TripLeg[];
  walkAfterLastMeters: number;
  totalWalkMeters: number;
  totalRideKm: number;
  /** Sum of leg flat fares, or null if any leg has no fare entry */
  totalFare: number | null;
  passengerType: PassengerType;
}

export type SearchStatus =
  | 'ok'
  | 'no_route'
  | 'no_origin_route'
  | 'no_dest_route'
  | 'no_both_route'
  | 'too_close'
  | 'outside_bounds';

export interface FindTripsResult {
  status: SearchStatus;
  trips: TripResult[];
  transferNodesCount: number;
}

export type TripSortMode = 'transfers' | 'fare' | 'walk';

export interface FindTripsOptions {
  originDestWalkM?: number;
  transferWalkM?: number;
  passengerType?: PassengerType;
  faresTable?: RouteFaresTable;
  sortBy?: TripSortMode;
}

// Module-level cache for precomputed transfer graphs (keyed by route set + threshold)
const transferGraphCache = new Map<string, TransferGraph>();

function getCacheKey(routes: Route[], transferWalkM: number): string {
  const sig = routes
    .map((r) => `${r.code}:${r.coordinates.length}:${r.lengthKm}`)
    .join('|');
  return `${transferWalkM}::${sig}`;
}

/**
 * Checks if a coordinate is within Iligan City bounds.
 */
export function isPointInIliganBounds(point: LngLat): boolean {
  const [minLng, minLat, maxLng, maxLat] = APP_CONFIG.iliganValidationBBox;
  return (
    point[0] >= minLng &&
    point[0] <= maxLng &&
    point[1] >= minLat &&
    point[1] <= maxLat
  );
}

/**
 * Precomputes transfer nodes between all pairs of routes that cross or come
 * within `transferWalkM` of each other.
 *
 * Consecutive overlapping vertices along the same road are grouped into ONE
 * transfer candidate at the closest point of the stretch, not hundreds.
 */
export function precomputeTransferGraph(
  routes: Route[],
  transferWalkM: number = TRANSFER_WALK_M
): TransferGraph {
  const key = getCacheKey(routes, transferWalkM);
  const cached = transferGraphCache.get(key);
  if (cached) return cached;

  const nodes: TransferNode[] = [];
  const adjacency = new Map<string, DirectedTransferEdge[]>();
  for (const r of routes) {
    adjacency.set(r.code, []);
  }

  for (let i = 0; i < routes.length; i++) {
    const rA = routes[i];
    if (rA.coordinates.length < 2) continue;

    for (let j = i + 1; j < routes.length; j++) {
      const rB = routes[j];
      if (rB.coordinates.length < 2) continue;

      let bestStretchNode: TransferNode | null = null;
      let cumulativeKmA = 0;

      for (let v = 0; v < rA.coordinates.length; v++) {
        const ptA = rA.coordinates[v];
        if (v > 0) {
          cumulativeKmA +=
            haversineDistanceMeters(rA.coordinates[v - 1], ptA) / 1000;
        }

        const projB = projectPointToLine(ptA, rB.coordinates);
        if (projB && projB.distanceMeters <= transferWalkM) {
          const candidate: TransferNode = {
            routeA: rA.code,
            routeB: rB.code,
            pointA: ptA,
            pointB: projB.projectedPoint,
            distKmA: cumulativeKmA,
            distKmB: projB.distanceAlongLineKm,
            walkMeters: Math.round(projB.distanceMeters),
          };
          if (
            !bestStretchNode ||
            candidate.walkMeters < bestStretchNode.walkMeters
          ) {
            bestStretchNode = candidate;
          }
        } else if (bestStretchNode) {
          nodes.push(bestStretchNode);
          bestStretchNode = null;
        }
      }

      if (bestStretchNode) {
        nodes.push(bestStretchNode);
      }
    }
  }

  for (const node of nodes) {
    adjacency.get(node.routeA)?.push({
      fromRoute: node.routeA,
      toRoute: node.routeB,
      fromPoint: node.pointA,
      toPoint: node.pointB,
      fromDistKm: node.distKmA,
      toDistKm: node.distKmB,
      walkMeters: node.walkMeters,
    });
    adjacency.get(node.routeB)?.push({
      fromRoute: node.routeB,
      toRoute: node.routeA,
      fromPoint: node.pointB,
      toPoint: node.pointA,
      fromDistKm: node.distKmB,
      toDistKm: node.distKmA,
      walkMeters: node.walkMeters,
    });
  }

  const graph: TransferGraph = { nodes, adjacency };
  transferGraphCache.set(key, graph);
  return graph;
}

/**
 * Finds all routes passing within `walkThresholdM` of a point, snapping to
 * the nearest position on each route line.
 */
export function snapPointToRoutes(
  point: LngLat,
  routes: Route[],
  walkThresholdM: number = ORIGIN_DEST_WALK_M
): RouteSnap[] {
  const snaps: RouteSnap[] = [];
  for (const route of routes) {
    if (route.coordinates.length < 2) continue;
    const proj = projectPointToLine(point, route.coordinates);
    if (proj && proj.distanceMeters <= walkThresholdM) {
      snaps.push({
        route,
        projection: proj,
        walkMeters: Math.round(proj.distanceMeters),
      });
    }
  }
  return snaps;
}

function buildLeg(
  route: Route,
  fromDistKm: number,
  toDistKm: number,
  boardPoint: LngLat,
  alightPoint: LngLat,
  walkBeforeMeters: number,
  passengerType: PassengerType,
  faresTable: RouteFaresTable
): TripLeg | null {
  const isForward = toDistKm > fromDistKm;
  if (!isForward && !route.twoWay) {
    return null;
  }

  const rideKm = Number(Math.abs(toDistKm - fromDistKm).toFixed(3));
  if (rideKm < MIN_RIDE_KM) return null;

  const startKm = Math.min(fromDistKm, toDistKm);
  const endKm = Math.max(fromDistKm, toDistKm);
  const rawCoords = sliceLineByDistance(route.coordinates, startKm, endKm);
  const rideCoords = isForward ? rawCoords : [...rawCoords].reverse();

  const fare = getRouteFlatFare(route.code, passengerType, faresTable);

  return {
    routeCode: route.code,
    routeName: route.name,
    routeColor: route.color || getRouteColor(route.code),
    boardPoint,
    alightPoint,
    rideKm,
    fare,
    walkBeforeMeters: Math.round(walkBeforeMeters),
    rideCoords,
  };
}

function sumLegFares(legs: TripLeg[]): number | null {
  let total = 0;
  for (const leg of legs) {
    if (leg.fare === null) return null;
    total += leg.fare;
  }
  return total;
}

/**
 * Finds the best jeepney trips (0, 1, or 2 transfers) from `origin` to `destination`.
 * Pure TypeScript, zero UI code, runs client-side using precomputed transfer nodes.
 */
export function findTrips(
  origin: LngLat,
  destination: LngLat,
  routes: Route[],
  options: FindTripsOptions = {}
): FindTripsResult {
  const originDestWalkM = options.originDestWalkM ?? ORIGIN_DEST_WALK_M;
  const transferWalkM = options.transferWalkM ?? TRANSFER_WALK_M;
  const passengerType = options.passengerType ?? 'regular';
  const faresTable = options.faresTable ?? ROUTE_FARES;
  const sortBy = options.sortBy ?? 'transfers';

  if (!isPointInIliganBounds(origin) || !isPointInIliganBounds(destination)) {
    return { status: 'outside_bounds', trips: [], transferNodesCount: 0 };
  }

  if (haversineDistanceMeters(origin, destination) < TOO_CLOSE_METERS) {
    return { status: 'too_close', trips: [], transferNodesCount: 0 };
  }

  const graph = precomputeTransferGraph(routes, transferWalkM);
  const routeByCode = new Map<string, Route>();
  for (const r of routes) routeByCode.set(r.code, r);

  const originSnaps = snapPointToRoutes(origin, routes, originDestWalkM);
  const destSnaps = snapPointToRoutes(destination, routes, originDestWalkM);

  if (originSnaps.length === 0 && destSnaps.length === 0) {
    return {
      status: 'no_both_route',
      trips: [],
      transferNodesCount: graph.nodes.length,
    };
  }
  if (originSnaps.length === 0) {
    return {
      status: 'no_origin_route',
      trips: [],
      transferNodesCount: graph.nodes.length,
    };
  }
  if (destSnaps.length === 0) {
    return {
      status: 'no_dest_route',
      trips: [],
      transferNodesCount: graph.nodes.length,
    };
  }

  const destSnapByCode = new Map<string, RouteSnap>();
  for (const ds of destSnaps) {
    destSnapByCode.set(ds.route.code, ds);
  }

  const allCandidates: TripResult[] = [];

  // ── 1. Direct trips (0 transfers) ─────────────────────────────────────
  for (const oSnap of originSnaps) {
    const dSnap = destSnapByCode.get(oSnap.route.code);
    if (!dSnap) continue;

    const leg = buildLeg(
      oSnap.route,
      oSnap.projection.distanceAlongLineKm,
      dSnap.projection.distanceAlongLineKm,
      oSnap.projection.projectedPoint,
      dSnap.projection.projectedPoint,
      oSnap.walkMeters,
      passengerType,
      faresTable
    );
    if (!leg) continue;

    const totalWalkMeters = leg.walkBeforeMeters + dSnap.walkMeters;
    allCandidates.push({
      id: `direct-${leg.routeCode}`,
      transfers: 0,
      legs: [leg],
      walkAfterLastMeters: dSnap.walkMeters,
      totalWalkMeters,
      totalRideKm: leg.rideKm,
      totalFare: sumLegFares([leg]),
      passengerType,
    });
  }

  const bestDirectRideKm =
    allCandidates.length > 0
      ? Math.min(...allCandidates.map((t) => t.totalRideKm))
      : Infinity;

  // ── 2. One-transfer trips (2 jeeps: R1 -> R2) ─────────────────────────
  const oneTransferCandidates: TripResult[] = [];
  const bestOneByPair = new Map<string, TripResult>();

  for (const oSnap of originSnaps) {
    const r1 = oSnap.route;
    const edges1 = graph.adjacency.get(r1.code) ?? [];

    for (const e1 of edges1) {
      if (e1.toRoute === r1.code) continue;
      const dSnap = destSnapByCode.get(e1.toRoute);
      if (!dSnap) continue;

      const r2 = dSnap.route;
      const leg1 = buildLeg(
        r1,
        oSnap.projection.distanceAlongLineKm,
        e1.fromDistKm,
        oSnap.projection.projectedPoint,
        e1.fromPoint,
        oSnap.walkMeters,
        passengerType,
        faresTable
      );
      if (!leg1) continue;

      const leg2 = buildLeg(
        r2,
        e1.toDistKm,
        dSnap.projection.distanceAlongLineKm,
        e1.toPoint,
        dSnap.projection.projectedPoint,
        e1.walkMeters,
        passengerType,
        faresTable
      );
      if (!leg2) continue;

      const totalRideKm = Number((leg1.rideKm + leg2.rideKm).toFixed(3));
      if (bestDirectRideKm < Infinity && totalRideKm >= bestDirectRideKm) {
        continue;
      }

      const totalWalkMeters =
        leg1.walkBeforeMeters + leg2.walkBeforeMeters + dSnap.walkMeters;
      const pairKey = `${r1.code}->${r2.code}`;

      const candidate: TripResult = {
        id: `1t-${pairKey}`,
        transfers: 1,
        legs: [leg1, leg2],
        walkAfterLastMeters: dSnap.walkMeters,
        totalWalkMeters,
        totalRideKm,
        totalFare: sumLegFares([leg1, leg2]),
        passengerType,
      };

      const prev = bestOneByPair.get(pairKey);
      if (
        !prev ||
        candidate.totalWalkMeters < prev.totalWalkMeters ||
        (candidate.totalWalkMeters === prev.totalWalkMeters &&
          candidate.totalRideKm < prev.totalRideKm)
      ) {
        bestOneByPair.set(pairKey, candidate);
      }
    }
  }

  for (const c of bestOneByPair.values()) {
    oneTransferCandidates.push(c);
    allCandidates.push(c);
  }

  const bestSimplerRideKm = Math.min(
    bestDirectRideKm,
    oneTransferCandidates.length > 0
      ? Math.min(...oneTransferCandidates.map((t) => t.totalRideKm))
      : Infinity
  );

  // ── 3. Two-transfer trips (3 jeeps: R1 -> R2 -> R3) ───────────────────
  const bestTwoByTriple = new Map<string, TripResult>();

  for (const oSnap of originSnaps) {
    const r1 = oSnap.route;
    const edges1 = graph.adjacency.get(r1.code) ?? [];

    for (const e1 of edges1) {
      const r2 = routeByCode.get(e1.toRoute);
      if (!r2 || r2.code === r1.code) continue;

      const leg1 = buildLeg(
        r1,
        oSnap.projection.distanceAlongLineKm,
        e1.fromDistKm,
        oSnap.projection.projectedPoint,
        e1.fromPoint,
        oSnap.walkMeters,
        passengerType,
        faresTable
      );
      if (!leg1) continue;

      const edges2 = graph.adjacency.get(r2.code) ?? [];
      for (const e2 of edges2) {
        if (e2.toRoute === r1.code || e2.toRoute === r2.code) continue;
        const dSnap = destSnapByCode.get(e2.toRoute);
        if (!dSnap) continue;

        const r3 = dSnap.route;
        const leg2 = buildLeg(
          r2,
          e1.toDistKm,
          e2.fromDistKm,
          e1.toPoint,
          e2.fromPoint,
          e1.walkMeters,
          passengerType,
          faresTable
        );
        if (!leg2) continue;

        const leg3 = buildLeg(
          r3,
          e2.toDistKm,
          dSnap.projection.distanceAlongLineKm,
          e2.toPoint,
          dSnap.projection.projectedPoint,
          e2.walkMeters,
          passengerType,
          faresTable
        );
        if (!leg3) continue;

        const totalRideKm = Number(
          (leg1.rideKm + leg2.rideKm + leg3.rideKm).toFixed(3)
        );
        if (bestSimplerRideKm < Infinity && totalRideKm >= bestSimplerRideKm) {
          continue;
        }

        const totalWalkMeters =
          leg1.walkBeforeMeters +
          leg2.walkBeforeMeters +
          leg3.walkBeforeMeters +
          dSnap.walkMeters;
        const tripleKey = `${r1.code}->${r2.code}->${r3.code}`;

        const candidate: TripResult = {
          id: `2t-${tripleKey}`,
          transfers: 2,
          legs: [leg1, leg2, leg3],
          walkAfterLastMeters: dSnap.walkMeters,
          totalWalkMeters,
          totalRideKm,
          totalFare: sumLegFares([leg1, leg2, leg3]),
          passengerType,
        };

        const prev = bestTwoByTriple.get(tripleKey);
        if (
          !prev ||
          candidate.totalWalkMeters < prev.totalWalkMeters ||
          (candidate.totalWalkMeters === prev.totalWalkMeters &&
            candidate.totalRideKm < prev.totalRideKm)
        ) {
          bestTwoByTriple.set(tripleKey, candidate);
        }
      }
    }
  }

  for (const c of bestTwoByTriple.values()) {
    allCandidates.push(c);
  }

  // Rank according to selected sort mode
  allCandidates.sort((a, b) => {
    const fareA = a.totalFare ?? Infinity;
    const fareB = b.totalFare ?? Infinity;

    if (sortBy === 'fare') {
      if (fareA !== fareB) return fareA - fareB;
      if (a.transfers !== b.transfers) return a.transfers - b.transfers;
      return a.totalWalkMeters - b.totalWalkMeters;
    }

    if (sortBy === 'walk') {
      if (a.totalWalkMeters !== b.totalWalkMeters) {
        return a.totalWalkMeters - b.totalWalkMeters;
      }
      if (a.transfers !== b.transfers) return a.transfers - b.transfers;
      return a.totalRideKm - b.totalRideKm;
    }

    // Default ('transfers'): fewest transfers, then ride distance, then total walk
    if (a.transfers !== b.transfers) return a.transfers - b.transfers;
    const rideDiff = a.totalRideKm - b.totalRideKm;
    if (Math.abs(rideDiff) > 0.05) return rideDiff;
    if (a.totalWalkMeters !== b.totalWalkMeters) {
      return a.totalWalkMeters - b.totalWalkMeters;
    }
    return fareA - fareB;
  });

  const best3 = allCandidates.slice(0, MAX_TRIP_RESULTS);

  return {
    status: best3.length > 0 ? 'ok' : 'no_route',
    trips: best3,
    transferNodesCount: graph.nodes.length,
  };
}

import fs from 'fs';
import path from 'path';
import {
  haversineDistanceMeters,
  calculateLineLengthKm,
  projectPointToSegment,
} from './geo';
import { DirectoryRouteEntry, LngLat, RetraceStretch, Route, RouteMeta } from './types';
import { APP_CONFIG, getRouteColor } from './config';

const DEFAULT_ROUTES_DIR = path.resolve(process.cwd(), 'Jeepney Routes (GeoJSON)');
const DEFAULT_META_FILE = path.resolve(process.cwd(), 'data', 'routes-meta.json');
const DEFAULT_DIRECTORY_FILE = path.resolve(process.cwd(), 'data', 'routes-directory.json');

// Matches "(CODE) Name.geojson" with flexible spacing and alphanumeric/dash codes
const FILENAME_REGEX = /^\(\s*([A-Za-z0-9-]+)\s*\)\s*(.+)\.geojson$/i;

export interface ParsedFilename {
  code: string;
  name: string;
}

/**
 * Parses "(CODE) Origin - Destination.geojson" into normalized uppercase code and name.
 * Returns null if the filename does not follow the convention.
 */
export function parseRouteFilename(filename: string): ParsedFilename | null {
  const match = filename.match(FILENAME_REGEX);
  if (!match) return null;
  const code = match[1].trim().toUpperCase();
  const name = match[2].trim();
  if (!code || !name) return null;
  return { code, name };
}

/**
 * Natural sort comparator for route codes (e.g. 5A before 6B before 10).
 */
export function compareRouteCodes(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

/**
 * Removes duplicate consecutive coordinates from a polyline.
 * Does NOT simplify or smooth the line.
 */
export function deduplicatePoints(coords: LngLat[]): LngLat[] {
  if (coords.length <= 1) return coords;
  const result: LngLat[] = [coords[0]];
  for (let i = 1; i < coords.length; i++) {
    const prev = result[result.length - 1];
    const curr = coords[i];
    if (prev[0] !== curr[0] || prev[1] !== curr[1]) {
      result.push(curr);
    }
  }
  return result;
}

/**
 * Normalizes a raw coordinate array, accepting optional 3rd altitude value [lng, lat, alt]
 * and returning clean [lng, lat] pairs. Returns null if any coordinate is malformed.
 */
function normalizeLineCoordinates(rawCoords: unknown): LngLat[] | null {
  if (!Array.isArray(rawCoords)) return null;
  const result: LngLat[] = [];
  for (const pt of rawCoords) {
    if (!Array.isArray(pt) || pt.length < 2) return null;
    const lng = Number(pt[0]);
    const lat = Number(pt[1]);
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
    result.push([lng, lat]);
  }
  return result;
}

/**
 * Checks whether all coordinates fall inside the tolerant Iligan City bounding box.
 */
export function areCoordinatesInIliganBounds(
  coords: LngLat[],
  bbox: [number, number, number, number] = APP_CONFIG.iliganValidationBBox
): boolean {
  const [minLng, minLat, maxLng, maxLat] = bbox;
  for (const [lng, lat] of coords) {
    if (lng < minLng || lng > maxLng || lat < minLat || lat > maxLat) {
      return false;
    }
  }
  return true;
}

/**
 * Stitches multiple line segments into continuous lines when endpoints are within maxGapMeters.
 * Keeps pieces separate in `segments` when a gap exceeds maxGapMeters so the map never draws
 * a fake straight jump line across the city.
 */
export function stitchLinePieces(
  rawPieces: LngLat[][],
  maxGapMeters: number = APP_CONFIG.maxStitchGapMeters
): { coordinates: LngLat[]; segments: LngLat[][]; gapWarnings: string[] } {
  const pieces = rawPieces.map(deduplicatePoints).filter((p) => p.length >= 2);
  if (pieces.length === 0) {
    return { coordinates: [], segments: [], gapWarnings: ['No valid line pieces found'] };
  }
  if (pieces.length === 1) {
    return { coordinates: pieces[0], segments: [pieces[0]], gapWarnings: [] };
  }

  const gapWarnings: string[] = [];
  const remaining = [...pieces];
  const segments: LngLat[][] = [[...remaining.shift()!]];

  while (remaining.length > 0) {
    const currentSeg = segments[segments.length - 1];
    const lastPoint = currentSeg[currentSeg.length - 1];
    let bestIndex = 0;
    let bestDist = Infinity;
    let shouldReverse = false;

    for (let i = 0; i < remaining.length; i++) {
      const piece = remaining[i];
      const startPoint = piece[0];
      const endPoint = piece[piece.length - 1];

      const distToStart = haversineDistanceMeters(lastPoint, startPoint);
      const distToEnd = haversineDistanceMeters(lastPoint, endPoint);

      if (distToStart < bestDist) {
        bestDist = distToStart;
        bestIndex = i;
        shouldReverse = false;
      }
      if (distToEnd < bestDist) {
        bestDist = distToEnd;
        bestIndex = i;
        shouldReverse = true;
      }
    }

    const [nextPiece] = remaining.splice(bestIndex, 1);
    const orientedPiece = shouldReverse ? [...nextPiece].reverse() : nextPiece;

    if (bestDist > maxGapMeters) {
      gapWarnings.push(
        `Gap of ${Math.round(bestDist)}m between line pieces (exceeds ${maxGapMeters}m)`
      );
      // Start a new disconnected visual segment instead of drawing a fake straight jump line
      segments.push(deduplicatePoints(orientedPiece));
    } else {
      const startIdx =
        haversineDistanceMeters(lastPoint, orientedPiece[0]) < 1 ? 1 : 0;
      for (let k = startIdx; k < orientedPiece.length; k++) {
        currentSeg.push(orientedPiece[k]);
      }
    }
  }

  const cleanedSegments = segments.map(deduplicatePoints).filter((s) => s.length >= 2);
  // Primary coordinates for projection/length: use the longest continuous segment
  const primary = [...cleanedSegments].sort((a, b) => b.length - a.length)[0] ?? [];

  return {
    coordinates: primary,
    segments: cleanedSegments,
    gapWarnings,
  };
}

/**
 * Detects stretches where a route retraces the same road (self-overlapping segments).
 * Returns stretches >= 30m with their length in meters and start/end coordinates.
 */
export function detectRetracedStretches(
  coords: LngLat[],
  thresholdMeters: number = 25,
  minStretchMeters: number = 30
): RetraceStretch[] {
  if (coords.length < 6) return [];

  const stretches: RetraceStretch[] = [];
  let activeStart: LngLat | null = null;
  let activeEnd: LngLat | null = null;
  let activeLength = 0;

  const flushActive = () => {
    if (activeStart && activeEnd && activeLength >= minStretchMeters) {
      stretches.push({
        lengthMeters: Math.round(activeLength),
        start: activeStart,
        end: activeEnd,
      });
    }
    activeStart = null;
    activeEnd = null;
    activeLength = 0;
  };

  for (let i = 4; i < coords.length - 1; i++) {
    const a = coords[i];
    const b = coords[i + 1];
    const mid: LngLat = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const segLen = haversineDistanceMeters(a, b);
    if (segLen === 0) continue;

    let retraced = false;
    // Compare midpoint against earlier non-adjacent segments (skip 3 neighboring segments)
    for (let j = 0; j < i - 3; j++) {
      const { distanceMeters } = projectPointToSegment(mid, coords[j], coords[j + 1]);
      if (distanceMeters <= thresholdMeters) {
        retraced = true;
        break;
      }
    }

    if (retraced) {
      if (!activeStart) activeStart = a;
      activeEnd = b;
      activeLength += segLen;
    } else {
      flushActive();
    }
  }

  flushActive();
  return stretches;
}

export interface GeoJsonParseResult {
  ok: boolean;
  coordinates: LngLat[];
  segments: LngLat[][];
  gapWarnings: string[];
  nonLineFeatures: string[];
  twoWay: boolean;
  error?: string;
}

interface RawGeoJsonObject {
  type?: unknown;
  features?: unknown;
  geometry?: unknown;
  properties?: unknown;
  coordinates?: unknown;
}

/**
 * Tolerantly parses a GeoJSON string into route coordinates, gap warnings,
 * and a list of ignored non-line features (e.g. Point landmarks).
 */
export function parseRouteGeoJson(rawContent: string): GeoJsonParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawContent);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Invalid JSON';
    return {
      ok: false,
      coordinates: [],
      segments: [],
      gapWarnings: [],
      nonLineFeatures: [],
      twoWay: true,
      error: `Invalid JSON: ${msg}`,
    };
  }

  if (!parsed || typeof parsed !== 'object') {
    return {
      ok: false,
      coordinates: [],
      segments: [],
      gapWarnings: [],
      nonLineFeatures: [],
      twoWay: true,
      error: 'GeoJSON root must be an object',
    };
  }

  const root = parsed as RawGeoJsonObject;
  const pieces: LngLat[][] = [];
  const nonLineFeatures: string[] = [];
  let twoWay = true;
  let malformedCoords = false;

  const inspectProps = (props: unknown) => {
    if (!props || typeof props !== 'object') return;
    const rec = props as Record<string, unknown>;
    if (rec.two_way === false || rec.twoWay === false) {
      twoWay = false;
    }
  };

  const describeNonLine = (geomType: string, props: unknown): string => {
    if (props && typeof props === 'object') {
      const rec = props as Record<string, unknown>;
      const label = rec.name ?? rec.title ?? rec.label;
      if (typeof label === 'string' && label.trim().length > 0) {
        return `${geomType}: ${label.trim()}`;
      }
    }
    return `${geomType} (unnamed)`;
  };

  const processGeometry = (geom: unknown, props: unknown) => {
    if (!geom || typeof geom !== 'object') return;
    const g = geom as RawGeoJsonObject;
    if (g.type === 'LineString') {
      const line = normalizeLineCoordinates(g.coordinates);
      if (!line) {
        malformedCoords = true;
        return;
      }
      pieces.push(line);
    } else if (g.type === 'MultiLineString' && Array.isArray(g.coordinates)) {
      for (const rawLine of g.coordinates) {
        const line = normalizeLineCoordinates(rawLine);
        if (!line) {
          malformedCoords = true;
          return;
        }
        pieces.push(line);
      }
    } else if (typeof g.type === 'string') {
      nonLineFeatures.push(describeNonLine(g.type, props));
    }
  };

  if (root.type === 'FeatureCollection' && Array.isArray(root.features)) {
    for (const feature of root.features) {
      if (!feature || typeof feature !== 'object') continue;
      const f = feature as RawGeoJsonObject;
      inspectProps(f.properties);
      processGeometry(f.geometry, f.properties);
    }
  } else if (root.type === 'Feature') {
    inspectProps(root.properties);
    processGeometry(root.geometry, root.properties);
  } else if (root.type === 'LineString' || root.type === 'MultiLineString') {
    processGeometry(root, {});
  } else {
    return {
      ok: false,
      coordinates: [],
      segments: [],
      gapWarnings: [],
      nonLineFeatures,
      twoWay: true,
      error: `Unsupported GeoJSON type: ${String(root.type ?? 'unknown')}`,
    };
  }

  if (malformedCoords) {
    return {
      ok: false,
      coordinates: [],
      segments: [],
      gapWarnings: [],
      nonLineFeatures,
      twoWay,
      error: 'Malformed coordinates in line geometry',
    };
  }

  if (pieces.length === 0) {
    return {
      ok: false,
      coordinates: [],
      segments: [],
      gapWarnings: [],
      nonLineFeatures,
      twoWay,
      error: 'No LineString or MultiLineString geometry found',
    };
  }

  const { coordinates, segments, gapWarnings } = stitchLinePieces(pieces);
  if (coordinates.length < 2) {
    return {
      ok: false,
      coordinates: [],
      segments: [],
      gapWarnings,
      nonLineFeatures,
      twoWay,
      error: 'Route has fewer than 2 distinct coordinates',
    };
  }

  if (!areCoordinatesInIliganBounds(coordinates)) {
    return {
      ok: false,
      coordinates,
      segments,
      gapWarnings,
      nonLineFeatures,
      twoWay,
      error: 'Coordinates fall outside Iligan City bounds (lon 123.9-124.5, lat 7.9-8.5)',
    };
  }

  return {
    ok: true,
    coordinates,
    segments,
    gapWarnings,
    nonLineFeatures,
    twoWay,
  };
}

/**
 * Loads optional metadata from data/routes-meta.json.
 */
export function loadRoutesMeta(
  metaFile: string = DEFAULT_META_FILE
): Record<string, RouteMeta> {
  if (!fs.existsSync(metaFile)) {
    return {};
  }
  try {
    const raw = fs.readFileSync(metaFile, 'utf-8');
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const rawMap = parsed as Record<string, RouteMeta>;
    // Normalize keys to uppercase so "5a" and "5A" both match
    const normalized: Record<string, RouteMeta> = {};
    for (const [k, v] of Object.entries(rawMap)) {
      normalized[k.trim().toUpperCase()] = v;
    }
    return normalized;
  } catch (err) {
    console.warn(`Warning: Could not parse ${metaFile}:`, err);
    return {};
  }
}

/**
 * Picks a palette color for a route that does not clash with its immediate neighbors.
 */
function pickNonClashingColor(code: string, prevColor: string | null): string {
  const palette = APP_CONFIG.colors.routePalettes;
  const preferred = getRouteColor(code);
  if (preferred !== prevColor) return preferred;
  const alt = palette.find((c) => c !== prevColor);
  return alt ?? preferred;
}

/**
 * Loads all valid routes from Jeepney Routes (GeoJSON)/ at build time.
 * Tolerant: skips invalid or out-of-bounds files without throwing,
 * and auto-generates default metadata when a route has no entry in routes-meta.json.
 */
export function loadAllRoutes(
  routesDir: string = DEFAULT_ROUTES_DIR,
  metaFile: string = DEFAULT_META_FILE
): Route[] {
  if (!fs.existsSync(routesDir)) {
    console.warn(`Warning: Routes directory not found at ${routesDir}`);
    return [];
  }

  const metaMap = loadRoutesMeta(metaFile);
  const fileNames = fs.readdirSync(routesDir);
  const routes: Route[] = [];

  for (const filename of fileNames) {
    if (!filename.toLowerCase().endsWith('.geojson')) continue;

    const parsedName = parseRouteFilename(filename);
    if (!parsedName) {
      console.warn(`Warning: Skipping ${filename} (invalid filename convention).`);
      continue;
    }

    const { code, name } = parsedName;
    const filePath = path.join(routesDir, filename);

    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      const result = parseRouteGeoJson(content);

      if (!result.ok) {
        console.warn(`Warning: Skipping ${filename} (${result.error}).`);
        continue;
      }

      const lengthKm = calculateLineLengthKm(result.coordinates);
      const meta = metaMap[code] ?? {};
      const isTwoWay = meta.oneWay === true ? false : result.twoWay;

      // Collect non-fatal warnings for UI notice
      const warnings: string[] = [...result.gapWarnings];
      if (lengthKm < APP_CONFIG.minRouteLengthKm) {
        warnings.push(`Very short route (${lengthKm.toFixed(2)} km)`);
      }
      const retraces = detectRetracedStretches(result.coordinates);
      if (retraces.length > 0) {
        const totalRetraceM = retraces.reduce((s, r) => s + r.lengthMeters, 0);
        warnings.push(`Retraces road for ~${totalRetraceM}m`);
      }

      routes.push({
        code,
        name: meta.name ?? name,
        filename,
        coordinates: result.coordinates,
        displaySegments: result.segments,
        lengthKm,
        twoWay: isTwoWay,
        group: meta.group ?? (code.replace(/[^\d]/g, '') || 'Other'),
        color: meta.color ?? '',
        zone: meta.zone ?? 'Iligan City',
        terminals: meta.terminals ?? null,
        status: meta.status ?? 'operating',
        source: meta.source ?? 'LGU Route Directory',
        verified: meta.verified ?? false,
        lastVerified: meta.verifiedOn ?? meta.last_verified ?? null,
        fareRuleId: meta.fareRuleId ?? APP_CONFIG.defaultFareRuleId,
        observedFare: meta.observed_fare ?? null,
        landmarks: Array.isArray(meta.landmarks)
          ? meta.landmarks.filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
          : [],
        notes: meta.notes ?? null,
        gapWarnings: result.gapWarnings,
        warnings,
      });
    } catch (err) {
      console.warn(`Warning: Error reading ${filename}:`, err);
    }
  }

  // Sort routes in natural order (5A before 6B before 10)
  routes.sort((a, b) => compareRouteCodes(a.code, b.code));

  // Assign non-clashing default colors for any route without an explicit color
  let prevColor: string | null = null;
  for (const route of routes) {
    if (!route.color) {
      route.color = pickNonClashingColor(route.code, prevColor);
    }
    prevColor = route.color;
  }

  return routes;
}

/**
 * Loads the full directory of routes (including unmapped ones) from data/routes-directory.json.
 */
export function loadRoutesDirectory(
  directoryFile: string = DEFAULT_DIRECTORY_FILE
): DirectoryRouteEntry[] {
  if (!fs.existsSync(directoryFile)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(directoryFile, 'utf-8');
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return [];
    const list = (parsed as { routes?: unknown }).routes;
    if (!Array.isArray(list)) return [];

    const entries: DirectoryRouteEntry[] = [];
    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      if (typeof rec.code === 'string' && typeof rec.name === 'string') {
        const code = rec.code.trim().toUpperCase();
        const group =
          typeof rec.group === 'string' && rec.group.trim().length > 0
            ? rec.group.trim()
            : code.replace(/[^\d]/g, '') || 'Other';
        entries.push({ code, name: rec.name.trim(), group });
      }
    }
    entries.sort((a, b) => compareRouteCodes(a.code, b.code));
    return entries;
  } catch (err) {
    console.warn(`Warning: Could not parse ${directoryFile}:`, err);
    return [];
  }
}

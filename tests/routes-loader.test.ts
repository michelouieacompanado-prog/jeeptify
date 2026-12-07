import fs from 'fs';
import os from 'os';
import path from 'path';
import { describe, it, expect, afterEach } from 'vitest';
import {
  stitchLinePieces,
  loadAllRoutes,
  parseRouteGeoJson,
  parseRouteFilename,
  compareRouteCodes,
  detectRetracedStretches,
} from '../src/lib/routes-loader';
import { validateRoutesDirectory } from '../src/lib/route-validator';
import { LngLat } from '../src/lib/types';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jeeptify-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('Routes Loader', () => {
  it('stitches multi-line segments by endpoint proximity', () => {
    const piece1: LngLat[] = [
      [124.24, 8.22],
      [124.24, 8.23],
    ];
    const piece2Reversed: LngLat[] = [
      [124.24, 8.24],
      [124.24, 8.2301],
    ];

    const { coordinates, gapWarnings } = stitchLinePieces([piece1, piece2Reversed], 100);
    expect(coordinates.length).toBeGreaterThanOrEqual(3);
    expect(gapWarnings.length).toBe(0);
    expect(coordinates[coordinates.length - 1][1]).toBeCloseTo(8.24, 3);
  });

  it('reports gap warnings when gap between pieces exceeds threshold', () => {
    const piece1: LngLat[] = [
      [124.24, 8.22],
      [124.24, 8.23],
    ];
    const piece2Far: LngLat[] = [
      [124.24, 8.235],
      [124.24, 8.245],
    ];

    const { gapWarnings } = stitchLinePieces([piece1, piece2Far], 50);
    expect(gapWarnings.length).toBe(1);
    expect(gapWarnings[0]).toContain('exceeds 50m');
  });

  it('loads real pilot routes from folder without hardcoding and keeps 5A unverified', () => {
    const routes = loadAllRoutes();
    expect(routes.length).toBeGreaterThanOrEqual(3);

    const routeCodes = routes.map((r) => r.code);
    expect(routeCodes).toContain('6B');
    expect(routeCodes).toContain('6C');
    expect(routeCodes).toContain('5A');

    const route6B = routes.find((r) => r.code === '6B');
    expect(route6B).toBeDefined();
    expect(route6B!.coordinates.length).toBeGreaterThan(100);
    expect(route6B!.lengthKm).toBeGreaterThan(3.0);
    expect(route6B!.verified).toBe(true);
    expect(route6B!.observedFare?.regular).toBe(15.0);

    const route5A = routes.find((r) => r.code === '5A');
    expect(route5A).toBeDefined();
    expect(route5A!.verified).toBe(false);
  });
});

describe('Phase 4: Tolerant GeoJSON Parser', () => {
  it('parses a valid FeatureCollection and ignores Point landmarks', () => {
    const json = JSON.stringify({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { name: 'City Hall' },
          geometry: { type: 'Point', coordinates: [124.241, 8.228] },
        },
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: [
              [124.24, 8.22],
              [124.245, 8.225],
            ],
          },
        },
      ],
    });
    const res = parseRouteGeoJson(json);
    expect(res.ok).toBe(true);
    expect(res.coordinates.length).toBe(2);
    expect(res.nonLineFeatures).toEqual(['Point: City Hall']);
  });

  it('parses a single Feature', () => {
    const json = JSON.stringify({
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'LineString',
        coordinates: [
          [124.24, 8.22],
          [124.25, 8.23],
        ],
      },
    });
    const res = parseRouteGeoJson(json);
    expect(res.ok).toBe(true);
    expect(res.coordinates.length).toBe(2);
  });

  it('parses MultiLineString and strips 3rd altitude value', () => {
    const json = JSON.stringify({
      type: 'MultiLineString',
      coordinates: [
        [
          [124.24, 8.22, 15.5],
          [124.245, 8.225, 16.0],
        ],
        [
          [124.245, 8.225, 16.0],
          [124.25, 8.23, 18.2],
        ],
      ],
    });
    const res = parseRouteGeoJson(json);
    expect(res.ok).toBe(true);
    expect(res.coordinates.length).toBe(3);
    expect(res.coordinates[0]).toEqual([124.24, 8.22]);
  });

  it('rejects coordinates outside Iligan City area', () => {
    const json = JSON.stringify({
      type: 'LineString',
      coordinates: [
        [121.0, 14.6], // Manila
        [121.01, 14.61],
      ],
    });
    const res = parseRouteGeoJson(json);
    expect(res.ok).toBe(false);
    expect(res.error).toContain('outside Iligan City bounds');
  });

  it('rejects invalid JSON and files with no line geometry', () => {
    expect(parseRouteGeoJson('{ bad json').ok).toBe(false);

    const noLine = JSON.stringify({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [124.24, 8.22] },
        },
      ],
    });
    const res = parseRouteGeoJson(noLine);
    expect(res.ok).toBe(false);
    expect(res.error).toContain('No LineString');
  });

  it('parses filenames with spaces, parentheses, dashes, and lowercase codes', () => {
    const p1 = parseRouteFilename('(6b) Ubaldo Laya - Greenfields.geojson');
    expect(p1).toEqual({ code: '6B', name: 'Ubaldo Laya - Greenfields' });

    const p2 = parseRouteFilename('( 10a )   Tibanga - City Plaza .geojson');
    expect(p2).toEqual({ code: '10A', name: 'Tibanga - City Plaza' });

    expect(parseRouteFilename('bad-filename.geojson')).toBeNull();
  });

  it('sorts route codes in natural order (5A before 6B before 10)', () => {
    const codes = ['10', '6C', '5A', '10A', '6B'];
    const sorted = [...codes].sort(compareRouteCodes);
    expect(sorted).toEqual(['5A', '6B', '6C', '10', '10A']);
  });
});

describe('Phase 4: Metadata Fallback & Validator Fixtures', () => {
  it('generates default metadata for a new route file and skips broken files', () => {
    const dir = makeTempDir();

    // Valid new route not in routes-meta.json
    fs.writeFileSync(
      path.join(dir, '(9A) New Barangay - Plaza.geojson'),
      JSON.stringify({
        type: 'LineString',
        coordinates: [
          [124.24, 8.22],
          [124.25, 8.23],
        ],
      })
    );

    // Broken file (invalid JSON)
    fs.writeFileSync(path.join(dir, '(9B) Broken Route.geojson'), '{ not valid');

    const emptyMeta = path.join(dir, 'missing-meta.json');
    const routes = loadAllRoutes(dir, emptyMeta);

    expect(routes.length).toBe(1);
    expect(routes[0].code).toBe('9A');
    expect(routes[0].verified).toBe(false);
    expect(routes[0].fareRuleId).toBe('default');
    expect(routes[0].color).toMatch(/^#[0-9A-F]{6}$/i);
  });

  it('detects a gap and a retraced stretch in a test fixture', () => {
    const dir = makeTempDir();

    // Gap fixture: two pieces > 50m apart
    fs.writeFileSync(
      path.join(dir, '(8A) Gap Test - Plaza.geojson'),
      JSON.stringify({
        type: 'FeatureCollection',
        features: [
          {
            type: 'Feature',
            geometry: {
              type: 'LineString',
              coordinates: [
                [124.24, 8.22],
                [124.242, 8.22],
              ],
            },
          },
          {
            type: 'Feature',
            geometry: {
              type: 'LineString',
              coordinates: [
                [124.245, 8.22], // ~330m gap
                [124.248, 8.22],
              ],
            },
          },
        ],
      })
    );

    // Retrace fixture: out-and-back along the same road (~550m each way)
    fs.writeFileSync(
      path.join(dir, '(8B) Retrace Test - Plaza.geojson'),
      JSON.stringify({
        type: 'LineString',
        coordinates: [
          [124.24, 8.22],
          [124.242, 8.22],
          [124.244, 8.22],
          [124.246, 8.22],
          [124.248, 8.22],
          [124.246, 8.22],
          [124.244, 8.22],
          [124.242, 8.22],
          [124.24, 8.22],
        ],
      })
    );

    // Broken file
    fs.writeFileSync(path.join(dir, '(8C) Broken.geojson'), '{ invalid');

    const summary = validateRoutesDirectory(dir);
    expect(summary.totalFiles).toBe(3);
    expect(summary.errorCount).toBe(1);
    expect(summary.warningCount).toBe(2);

    const gapReport = summary.reports.find((r) => r.code === '8A')!;
    expect(gapReport.status).toBe('WARNING');
    expect(gapReport.gapWarnings.length).toBeGreaterThan(0);

    const retraceReport = summary.reports.find((r) => r.code === '8B')!;
    expect(retraceReport.status).toBe('WARNING');
    expect(retraceReport.retraceStretches.length).toBeGreaterThan(0);
    expect(retraceReport.retraceStretches[0].lengthMeters).toBeGreaterThan(100);

    const brokenReport = summary.reports.find((r) => r.code === '8C')!;
    expect(brokenReport.status).toBe('ERROR');
  });

  it('detectRetracedStretches returns empty for non-overlapping line', () => {
    const straight: LngLat[] = [
      [124.24, 8.22],
      [124.245, 8.22],
      [124.25, 8.22],
      [124.255, 8.22],
      [124.26, 8.22],
      [124.265, 8.22],
    ];
    expect(detectRetracedStretches(straight)).toEqual([]);
  });
});

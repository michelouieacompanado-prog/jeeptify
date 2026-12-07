import fs from 'fs';
import path from 'path';
import { loadAllRoutes } from '../src/lib/routes-loader';
import { projectPointToLine } from '../src/lib/geo';
import { LngLat, Route } from '../src/lib/types';

const MAX_LANDMARK_DISTANCE_M = 40;
const OVERPASS_URL = 'https://overpass-api.de/api/interpreter';
const REPORT_FILE = path.resolve(process.cwd(), 'reports', 'landmark-suggestions.md');

interface OverpassElement {
  type: 'node' | 'way' | 'relation';
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
}

interface MatchedLandmark {
  name: string;
  category: string;
  distanceAlongKm: number;
  distanceFromLineM: number;
}

function getBBox(coords: LngLat[]): [number, number, number, number] {
  let minLng = Infinity;
  let minLat = Infinity;
  let maxLng = -Infinity;
  let maxLat = -Infinity;
  for (const [lng, lat] of coords) {
    if (lng < minLng) minLng = lng;
    if (lat < minLat) minLat = lat;
    if (lng > maxLng) maxLng = lng;
    if (lat > maxLat) maxLat = lat;
  }
  const pad = 0.001; // ~110 m buffer
  return [minLat - pad, minLng - pad, maxLat + pad, maxLng + pad];
}

function classifyElement(tags: Record<string, string>): string {
  if (tags.amenity === 'school' || tags.amenity === 'university' || tags.amenity === 'college') {
    return tags.amenity;
  }
  if (tags.amenity === 'hospital' || tags.amenity === 'clinic') return tags.amenity;
  if (tags.amenity === 'marketplace' || tags.shop === 'mall' || tags.shop === 'supermarket') {
    return tags.amenity ?? tags.shop;
  }
  if (tags.amenity === 'place_of_worship') return 'church/worship';
  if (tags.amenity === 'townhall' || tags.amenity === 'public_building') return 'government';
  if (tags.leisure === 'park') return 'park';
  if (tags.amenity === 'bus_station' || tags.public_transport === 'station') return 'terminal';
  if (tags.highway === 'traffic_signals' || tags.junction) return 'intersection';
  return 'landmark';
}

async function fetchOverpassPlaces(bbox: [number, number, number, number]): Promise<OverpassElement[]> {
  const [s, w, n, e] = bbox;
  const query = `
[out:json][timeout:25];
(
  nwr["amenity"~"^(school|university|college|hospital|clinic|marketplace|place_of_worship|townhall|public_building|bus_station)$"]["name"](${s},${w},${n},${e});
  nwr["shop"~"^(mall|supermarket)$"]["name"](${s},${w},${n},${e});
  nwr["leisure"="park"]["name"](${s},${w},${n},${e});
  nwr["public_transport"="station"]["name"](${s},${w},${n},${e});
  node["junction"]["name"](${s},${w},${n},${e});
);
out center tags;
`.trim();

  const res = await fetch(OVERPASS_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `data=${encodeURIComponent(query)}`,
  });

  if (!res.ok) {
    throw new Error(`Overpass API returned HTTP ${res.status} ${res.statusText}`);
  }
  const data = (await res.json()) as { elements?: OverpassElement[] };
  return data.elements ?? [];
}

function matchLandmarksForRoute(
  route: Route,
  elements: OverpassElement[]
): MatchedLandmark[] {
  const seen = new Set<string>();
  const matched: MatchedLandmark[] = [];

  for (const el of elements) {
    const name = el.tags?.name?.trim();
    if (!name) continue;
    const lat = el.lat ?? el.center?.lat;
    const lon = el.lon ?? el.center?.lon;
    if (typeof lat !== 'number' || typeof lon !== 'number') continue;

    const proj = projectPointToLine([lon, lat], route.coordinates);
    if (!proj || proj.distanceMeters > MAX_LANDMARK_DISTANCE_M) continue;

    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    matched.push({
      name,
      category: classifyElement(el.tags ?? {}),
      distanceAlongKm: proj.distanceAlongLineKm,
      distanceFromLineM: Math.round(proj.distanceMeters),
    });
  }

  matched.sort((a, b) => a.distanceAlongKm - b.distanceAlongKm);
  return matched;
}

async function main() {
  const routes = loadAllRoutes();
  if (routes.length === 0) {
    console.log('No mapped routes found.');
    return;
  }

  console.log(`Suggesting landmarks within ${MAX_LANDMARK_DISTANCE_M}m for ${routes.length} routes via Overpass API...`);

  const lines: string[] = [
    '# Jeeptify Landmark Suggestions',
    '',
    `Generated from OpenStreetMap (Overpass API) within **${MAX_LANDMARK_DISTANCE_M} m** of each route line.`,
    'Review and copy verified names into `data/routes-meta.json` under `"landmarks": [...]`. This script never edits `routes-meta.json`.',
    '',
  ];

  for (const route of routes) {
    console.log(`Querying Overpass for (${route.code}) ${route.name}...`);
    try {
      const bbox = getBBox(route.coordinates);
      const elements = await fetchOverpassPlaces(bbox);
      const landmarks = matchLandmarksForRoute(route, elements);

      lines.push(`## (${route.code}) ${route.name}`);
      lines.push('');
      if (landmarks.length === 0) {
        lines.push('_No named OSM landmarks found within 40 m._');
      } else {
        for (const lm of landmarks) {
          lines.push(
            `- **${lm.name}** (${lm.category}) — km ${lm.distanceAlongKm.toFixed(2)}, ~${lm.distanceFromLineM} m from line`
          );
        }
        lines.push('');
        lines.push('```json');
        lines.push(JSON.stringify({ landmarks: landmarks.map((l) => l.name) }, null, 2));
        lines.push('```');
      }
      lines.push('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`Network/API error for ${route.code}: ${msg}`);
      lines.push(`## (${route.code}) ${route.name}`);
      lines.push('');
      lines.push(`> **Error fetching suggestions:** ${msg}`);
      lines.push('');
    }
  }

  const reportDir = path.dirname(REPORT_FILE);
  if (!fs.existsSync(reportDir)) {
    fs.mkdirSync(reportDir, { recursive: true });
  }
  fs.writeFileSync(REPORT_FILE, lines.join('\n'), 'utf-8');
  console.log(`Landmark suggestions written to: ${REPORT_FILE}`);
}

main().catch((err) => {
  console.error('Failed to run suggest:landmarks:', err instanceof Error ? err.message : err);
  process.exit(1);
});

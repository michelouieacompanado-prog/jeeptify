<div align="center">

<img src="public/icon-192.svg" alt="Jeeptify" width="64" height="64" />

# Jeeptify

Jeepney route map, flat fare guide, and transfer search for Iligan City.

[![Next.js](https://img.shields.io/badge/Next.js-13-111111?style=flat-square)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?style=flat-square)](https://www.typescriptlang.org/)
[![MapLibre GL](https://img.shields.io/badge/MapLibre_GL-3-396CB2?style=flat-square)](https://maplibre.org/)
[![Vitest](https://img.shields.io/badge/Vitest-37_tests-4F7A28?style=flat-square)](https://vitest.dev/)

</div>

---

Jeeptify is a client-side transit web app for Iligan City's Public Utility Jeepney (PUJ) network. All route geometry, transfer detection, and fare lookups run in the browser from static GeoJSON and JSON files in this repository—no database and no API keys required.

## What it does

- **Route browsing:** Select any mapped PUJ route (`1B`, `1N`, `5A`, `6B`, `6C`, `7A`, …) to draw its exact alignment, check flat fares (`Regular`, `Student`, `Senior`, `PWD`), inspect transfer intersections along the line, or compare two routes side-by-side.
- **Trip search with transfers:** Enter two places (local Iligan landmarks, Photon geocoding, GPS, or map pin drop) to find direct, 1-transfer, or 2-transfer jeepney trips with walking distances, estimated travel time, and total fare.
- **Commuter tools:** English / Bisaya toggle, nearby routes (`Near me` and tap-on-map *What passes here?*), saved places (`Home`, `School`, `Work`), offline fare table, Sukli change helper, live GPS drop-off alerts, voice directions, and QR/link sharing.
- **Map layers:** Local OpenFreeMap-derived Light, Muted, and Dark styles, plus toggleable OSM-verified Iligan landmark categories (`Malls`, `Schools`, `Hospitals`, `Civic`).

## Local setup

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm test` | Run Vitest unit tests (`tests/`) |
| `npm run validate:routes` | Validate GeoJSON files and write `reports/route-validation.md` |
| `npm run suggest:landmarks` | Query Overpass API for OSM places within 40 m of each route |
| `npm run build` | Run route validation (`prebuild`) and build for production |

## Adding routes

Drop a GeoJSON file directly into `Jeepney Routes (GeoJSON)/` using the filename convention:

```text
(CODE) Origin - Destination.geojson
```

Example: `(6B) Ubaldo Laya - Greenfields.geojson`.

- Accepts `FeatureCollection`, `Feature`, `LineString`, or `MultiLineString`. Optional altitude values are dropped; `Point` features are ignored for routing and logged in the validation report.
- Restarting `npm run dev` or rebuilding picks up new files automatically without code changes.
- Optional configuration lives outside the GeoJSON folder:
  - `data/fares.json` — flat fares per route code (`regular`, `student`, `senior`, `pwd`). Missing entries display *Fare not available*.
  - `data/routes-directory.json` — full directory list; entries without a GeoJSON file appear greyed out as *No data available yet* and are excluded from trip search.
  - `data/routes-meta.json` — optional `landmarks`, `color`, `oneWay`, and notes per route code.

## How trip search works

The routing module (`src/lib/find-rides.ts`) operates purely on polylines (no formal stop table):

1. **Snapping:** Origin and destination are projected onto every route passing within `ORIGIN_DEST_WALK_M` (`300 m`).
2. **Transfer graph:** On load, pairs of routes within `TRANSFER_WALK_M` (`400 m`) are precomputed once and cached. Contiguous overlapping corridors collapse into a single transfer candidate at the closest point.
3. **Search & ranking:** Evaluates 0-, 1-, and 2-transfer paths without repeating a route, prunes multi-transfer paths longer than simpler options, and returns up to the top 3 trips ranked by fewest transfers, ride distance, and total walking distance.
4. **Direction:** Routes default to two-way unless `oneWay: true` is set in `data/routes-meta.json`.

## Data sources & attribution

- **Route alignments:** Digitized from the Iligan City PUJ Route Directory (`Jeepney Routes (GeoJSON)/`).
- **Map tiles & styles:** [OpenFreeMap](https://openfreemap.org/) / OpenMapTiles (OpenStreetMap contributors).
- **Geocoding:** [Photon by Komoot](https://photon.komoot.io/) (OpenStreetMap contributors).
- **Weather:** [Open-Meteo](https://open-meteo.com/) (keyless current conditions for Iligan City).

## Limitations

- **Placeholder fares:** Values in `data/fares.json` are estimates pending official LTFRB tariff verification. The driver's collected fare and valid ID rules always apply.
- **Straight-line walking:** Walking distances to/from routes and between transfers use Haversine distance rather than a pedestrian street graph.
- **Transfer cap:** Trips requiring 3 or more transfers are not computed.
- **GPS requires HTTPS:** Browser geolocation (`Near me`, `Use my location`, and `Ride Mode`) only works on `localhost` or HTTPS deployments.

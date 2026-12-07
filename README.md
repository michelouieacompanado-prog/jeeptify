# Jeeptify — Iligan City Jeepney Route & Fare Map

A map-first web app for exploring Iligan City's Public Utility Jeepney (PUJ) routes, estimating fares, and finding jeepney trips (direct or with up to 2 transfers) between any two points.

---

## Tech Stack

- **Framework:** Next.js 13 (App Router) + TypeScript (strict) + Tailwind CSS
- **Map:** MapLibre GL JS with OpenFreeMap vector tiles (`public/map-style.json` Apple-style light map & `public/map-style-muted.json` muted gray map)
- **Geocoding:** Photon by Komoot (OpenStreetMap data), bounded to Iligan City
- **Icons:** `lucide-react`
- **Tests:** Vitest

---

## Setup & Running Locally

```cmd
cd /d D:\Users\User\Desktop\Jeeptify
npm install
npm run dev
```

Open **http://localhost:3000** in your browser.

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Next.js development server |
| `npm run validate:routes` | Validate all GeoJSON route files and write `reports/route-validation.md` |
| `npm test` | Run all Vitest unit tests |
| `.\node_modules\.bin\tsc.cmd --noEmit` | Run TypeScript type checking |
| `npm run build` | Runs `prebuild` (`validate:routes`) and builds the production app |

---

## How to Add a Route

1. Export or save your route as a GeoJSON file in **`Jeepney Routes (GeoJSON)/`**.
2. Name the file using the convention:
   ```text
   (CODE) Origin - Destination.geojson
   ```
   For example: `(6B) Ubaldo Laya - Greenfields.geojson`.
3. Accepted GeoJSON formats:
   - `FeatureCollection`, single `Feature`, or bare `LineString` / `MultiLineString`
   - Optional 3rd altitude value (`[lng, lat, alt]`) is automatically stripped
   - `Point` features (landmarks) are ignored for geometry and listed in the validation report
4. **No code changes required.** Restart `npm run dev` (or rebuild) and the new route will appear automatically in natural code order (`5A`, `6B`, `10`, etc.), with a non-clashing palette color and `verified: false` by default.
5. Optionally add metadata in `data/routes-meta.json` keyed by route code (`group`, `color`, `terminals`, `verified`, `verifiedOn`, `oneWay`, `fareRuleId`, `observed_fare`, `notes`).

---

## Data Validation

Run:

```cmd
npm run validate:routes
```

This checks every file in `Jeepney Routes (GeoJSON)/` without modifying any files, prints a summary table to the terminal, and writes a Markdown report to `reports/route-validation.md`.

- **Errors** (skipped safely without crashing the app): invalid JSON, missing line geometry, coordinates outside Iligan bounds (`lon 123.9–124.5`, `lat 7.9–8.5`), or missing route code in filename.
- **Warnings** (still loaded): gaps `> 50 m` between line pieces, retraced road stretches, very short routes (`< 0.5 km`), segments `> 500 m`, high point density (`> 250 pts/km`), or duplicate route codes.

---

## How Trip Search Works

Trip search runs entirely client-side in `src/lib/find-rides.ts`:

1. **Walking corridor (`WALK_THRESHOLD_M = 200`):** Origin and destination are snapped to every route passing within 200 m.
2. **Precomputed transfer nodes:** When route data loads, `precomputeTransferGraph()` finds places where two routes cross or come within 200 m of each other, grouping long shared road stretches into a single transfer candidate.
3. **0, 1, and 2 transfers:** Searches direct rides, 1-transfer (2 jeeps), and 2-transfer (3 jeeps) trips without re-using the same route twice, pruning multi-transfer trips that are longer than a simpler route.
4. **Direction:** Routes default to two-way (`twoWay: true`) unless `oneWay: true` is set in `data/routes-meta.json`.
5. **Ranking:** Sorted by fewest transfers, then total riding distance, then estimated fare, returning up to the best 3 trips.
6. **Fares:** Calculated per leg from `data/fares.json` (base fare, base distance, per-km rate, `ceil_0.50` rounding) with a 20% discount for Student, Senior citizen, and PWD passengers.

---

## Data Sources & Attribution

- **Route alignments:** Digitized from the Iligan City Public Utility Jeepney (PUJ) Route Directory (`Jeepney Routes (GeoJSON)/`).
- **Base map tiles & styles:** OpenFreeMap / OpenMapTiles (OpenStreetMap contributors).
- **Place search:** Photon by Komoot (`https://photon.komoot.io/api/`), powered by OpenStreetMap contributors.

---

## Known Limitations

- **Unverified placeholder fares:** `data/fares.json` uses placeholder rates (`"placeholder": true`) until official LTFRB tariff confirmation. All displayed fares are labeled as estimates.
- **Straight-line walking distances:** Origin, transfer, and destination walk distances use Haversine straight-line distance rather than a pedestrian street graph.
- **Max 2 transfers:** Trips requiring 3 or more transfers are out of scope in v1.
- **No formal stop database:** Routes are treated as continuous polylines; boarding/alighting is snapped to the nearest point along the route line.
- **Geolocation on mobile:** Browser geolocation requires HTTPS (or `localhost`).

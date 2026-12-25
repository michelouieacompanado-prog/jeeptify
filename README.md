<div align="center">

<img src="public/icon-192.svg" alt="Jeeptify Logo" width="84" height="84" />

# Jeeptify

**Map-first Public Utility Jeepney (PUJ) route guide, fare reference, and trip planner for Iligan City.**

![Next.js](https://img.shields.io/badge/Next.js-13-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![MapLibre GL](https://img.shields.io/badge/MapLibre_GL-3-396CB2?style=for-the-badge&logo=maplibre&logoColor=white)
![Vitest](https://img.shields.io/badge/Vitest-32_Passing-6E9F18?style=for-the-badge&logo=vitest&logoColor=white)
![PWA Ready](https://img.shields.io/badge/PWA-Installable-007AFF?style=for-the-badge)

</div>

---

## Overview

**Jeeptify** helps commuters in Iligan City browse jeepney routes on an interactive vector map, check flat fare estimates across passenger categories, and plan direct or multi-transfer trips (up to 2 transfers) between any two locations.

All routing, transfer detection, and fare lookups run client-side directly against static GeoJSON and JSON files, requiring **no database** and **no paid API keys**.

---

## Key Features

- **Interactive Map Experience**
  - Apple Maps–inspired frosted glass UI with collapsible desktop sidebar and 3-snap draggable mobile bottom sheet.
  - Switchable map styles: **Light**, **Muted**, and **Dark** (via OpenFreeMap vector tiles).
  - Toggleable Iligan landmark pins (`City Hall`, `MSU-IIT Tibanga`, `Public Plaza`, `GTLMH`, `Robinsons Place`, `Gaisano Mall`).
  - **Tap-on-Map "What Passes Here?"** explorer: tap any spot on the map to see every jeepney route within 300 m.
- **Route Browser & Fare Reference**
  - Natural route-code sorting (`1B`, `1N`, `5A`, `6B`, `6C`, `7A`, `10`, …) with group filter chips and search.
  - Displays full route directory (`data/routes-directory.json`), clearly marking unmapped routes as *No data available yet*.
  - Flat fare card per route (`Regular`, `Student`, `Senior`, `PWD`) plus a full scrollable **Offline Fare Table**.
  - Starred / favorite routes pinned to the top and persisted in `localStorage`.
  - **"Near Me"** GPS button to filter routes passing within 300 m.
- **Multi-Transfer Trip Planner**
  - Finds direct, 1-transfer, and 2-transfer trips using precomputed transfer nodes (`ORIGIN_DEST_WALK_M = 300 m`, `TRANSFER_WALK_M = 400 m`).
  - Curated local Iligan landmark quick-picks above **Photon** (OpenStreetMap) autocomplete results, plus map pin-drop and GPS origin support.
  - **Saved Places** (`Home`, `School`, `Work`) and **Recent Trips** stored locally.
  - **Live Ride Mode** with GPS drop-off distance tracking and vibration alerts within 250 m.
  - One-tap **Share** button for route (`/routes/[code]`) and trip (`/trip?from=...&to=...`) deep links.
- **Bilingual Support & Installability**
  - Built-in **English / Bisaya (Cebuano)** toggle persisted locally.
  - **PWA manifest, icons, and service worker** for home-screen installation and Google Play Store (TWA) packaging.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | Next.js 13 (App Router) + React 18 |
| Language | TypeScript (strict mode) |
| Styling | Tailwind CSS + custom frosted glass tokens + `Inter` font |
| Map Engine | MapLibre GL JS + OpenFreeMap vector tiles |
| Place Search | Photon by Komoot (OpenStreetMap data) |
| Icons | `lucide-react` |
| Testing | Vitest |

---

## Getting Started

```cmd
cd /d D:\Users\User\Desktop\Jeeptify
npm install
npm run dev
```

Open **http://localhost:3000** in your browser.

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start the local Next.js development server |
| `npm run validate:routes` | Validate all GeoJSON files and write `reports/route-validation.md` |
| `npm run suggest:landmarks` | Query Overpass API for OSM landmarks within 40 m of each route |
| `npm test` | Run all Vitest unit tests |
| `.\node_modules\.bin\tsc.cmd --noEmit` | Run strict TypeScript type checking |
| `npm run build` | Run `prebuild` validation and build for production |

---

## Adding a New Route

No code changes are required to add new routes:

1. Save your GeoJSON file in **`Jeepney Routes (GeoJSON)/`** using the naming convention:
   ```text
   (CODE) Origin - Destination.geojson
   ```
   Example: `(6B) Ubaldo Laya - Greenfields.geojson`
2. Supported formats: `FeatureCollection`, single `Feature`, `LineString`, or `MultiLineString` (optional altitude values are stripped automatically; non-line `Point` features are ignored and logged in the validation report).
3. Restart `npm run dev` or rebuild—the route appears automatically in natural code order.
4. Optionally add flat fares in [`data/fares.json`](data/fares.json), directory metadata in [`data/routes-directory.json`](data/routes-directory.json), and ordered landmarks or `oneWay: true` in [`data/routes-meta.json`](data/routes-meta.json).

---

## How Trip Search Works

Implemented as pure TypeScript modules in [`src/lib/find-rides.ts`](src/lib/find-rides.ts):

1. **Walking limits:** `ORIGIN_DEST_WALK_M = 300 m` for boarding/alighting; `TRANSFER_WALK_M = 400 m` between two jeeps.
2. **Precomputed transfer graph:** Routes that cross or come within 400 m are indexed once and cached. Long overlapping road stretches produce a single transfer node rather than duplicates.
3. **Search & pruning:** Computes direct (0-transfer), 2-leg (1-transfer), and 3-leg (2-transfer) trips without re-using any route twice, pruning multi-transfer trips that are longer than a simpler route.
4. **Ranking:** Sorted by fewest transfers → total ride distance → total walking distance, returning up to the best **3 trips**.
5. **Flat fares:** Each leg uses the route's flat fare from `data/fares.json` for the selected passenger category (`Regular`, `Student`, `Senior`, `PWD`). Missing entries show *Fare not available* instead of guessing.

---

## Project Structure

```text
Jeeptify/
├── Jeepney Routes (GeoJSON)/   # Read-only route GeoJSON files
├── data/
│   ├── fares.json              # Flat fare table per route code
│   ├── routes-directory.json   # Full route directory (mapped & unmapped)
│   └── routes-meta.json        # Optional route metadata & landmarks
├── public/
│   ├── manifest.json           # PWA manifest
│   ├── sw.js                   # Basic app-shell service worker
│   ├── icon-192.svg / icon-512.svg
│   ├── map-style.json          # Apple Maps–style light vector theme
│   └── map-style-muted.json    # Muted gray vector theme
├── reports/
│   └── route-validation.md     # Generated by npm run validate:routes
├── scripts/
│   ├── validate-data.ts        # GeoJSON validation & report CLI
│   └── suggest-landmarks.ts    # Overpass API landmark helper
├── src/
│   ├── app/                    # Next.js App Router pages & deep links
│   ├── components/             # Map, sheet, route list, trip search, modals
│   └── lib/                    # Geo math, loader, validator, search, fares, i18n
└── tests/                      # Vitest unit test suites
```

---

## Data Sources & Attribution

- **Jeepney route alignments:** Digitized from the Iligan City PUJ Route Directory (`Jeepney Routes (GeoJSON)/`).
- **Base map tiles & styles:** [OpenFreeMap](https://openfreemap.org/) / OpenMapTiles (OpenStreetMap contributors).
- **Place search:** [Photon by Komoot](https://photon.komoot.io/) (OpenStreetMap contributors).

---

## Known Limitations

- **Placeholder fares:** Flat fares in `data/fares.json` are estimates pending official LTFRB tariff confirmation. Always follow the driver's collected fare and valid ID rules.
- **Straight-line walking distances:** Origin, transfer, and destination walk distances use Haversine straight-line distance rather than a pedestrian street graph.
- **Maximum 2 transfers:** Trips requiring 3 or more transfers are outside v1 scope.
- **HTTPS required for GPS:** Mobile browser geolocation (*Near me*, *Use my location*, and *Live Ride Mode*) requires HTTPS or `localhost`.

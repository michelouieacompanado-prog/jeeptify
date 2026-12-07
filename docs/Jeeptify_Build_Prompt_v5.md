# Jeeptify: Build Prompt (v5)

You are a senior full-stack engineer and product designer. Build **Jeeptify**, a map-first web app that shows Iligan City's jeepney routes and fares on a real map and answers "how do I get to B?". It is a university project with a **two-week deadline**, and it must look and behave like a small, well-made production product, not a demo or a generated template.

Work in phases. **Before writing code, post a short plan** (stack, folder structure, data schema, design tokens, screen descriptions) and wait for my approval. After each phase, stop, tell me how to verify it, and wait.

The project folder is `Jeeptify/`. The route data already exists in the subfolder `Jeepney Routes (GeoJSON)/`. **Never edit, rename, move or delete anything in that folder.** I manage it and will keep adding files while you build. Treat it as read-only input.

---

## 1. Product

Jeeptify is **a real, full-screen map** with a floating panel on top, in the style of Apple Maps.

**Feature 1 (primary): Browse jeeps.** The user opens a list of jeepney routes. Picking one draws it on the map, zooms to fit, and shows its details and fare.

**Feature 2: "How do I get to B?"** The user sets a destination (search a place, or drop a pin on the map). The origin defaults to their current location or a pin. The app lists the jeeps that pass near both points in the right direction, with the estimated fare for that ride. Choosing a result draws the ride on the map.

## 2. Tech stack

- **Next.js (App Router) + TypeScript (strict) + Tailwind CSS**
- **MapLibre GL JS**, free keyless vector tiles (for example OpenFreeMap). Confirm the provider's current terms. Do not hammer the public OpenStreetMap tile servers.
- `lucide` icons (SVG), no emoji
- **Data is static JSON/GeoJSON in the repo**, loaded at build time. No database in v1.
- All search and fare logic runs **client-side** in TypeScript, in pure, tested functions
- **Vitest** for unit tests
- No paid APIs, no API keys needed to run

## 3. Data: the GeoJSON route files

The data is the **currently operating jeepney network**. Routes are identified by the route codes used on the city's PUJ Route Directory signboard (groups 1 to 9, a letter per route, for example `5A`, `6B`, `6C`). Do not use any other route numbering and do not invent routes.

### Source folder: `Jeepney Routes (GeoJSON)/`

One GeoJSON file per route, named exactly like this (do not rename them, and handle the spaces and parentheses correctly):

```
(5A) Del Carmen - Greenheights.geojson
(6B) Ubaldo Laya - Greenfields.geojson
(6C) Noria - Ubaldo Laya.geojson
```

- **Filename convention:** `(CODE) Name.geojson`. Parse the route **code** and **name** from the filename with a regular expression such as `^\((\w+)\)\s*(.+)\.geojson$`. The code (`6B`) is the route's identity and is shown everywhere as a badge.
- **Read these files at build time** from that folder (for example with Node `fs`), directly. Do not copy them into another folder and do not require a build step I must run by hand when I add a file. A new file that follows the convention must appear in the app after a restart or rebuild.
- **File contents:** a `FeatureCollection` or `Feature` containing a `LineString` (WGS84, `[longitude, latitude]` order). Be tolerant: ignore `Point` features, merge a `MultiLineString` or several `LineString` features into one ordered line, drop duplicate consecutive points, and ignore invalid styling properties such as `stroke`.
- Most routes are drawn as **one pass**, and the jeep returns on the same road. Treat every route as **two-way** by default unless a file's properties say `"two_way": false`.

### Optional metadata: `data/routes-meta.json`

Keep extra details **outside** the route folder. It is a map keyed by route code, and every field is optional:
`group`, `zone`, `terminals`, `status` (default `operating`), `source` (default `unknown`), `verified` (default `false`), `last_verified`, `observed_fare` (see section 4), `notes`.
The app must work with this file missing or incomplete. Show unverified routes with a quiet "Unverified" label.

### Rules

1. Never invent data. Unknown values are `null` and the UI handles them.
2. **Pilot routes: `6B` and `6C`.** Build and verify these end-to-end first, from data to map to fare. Then use `5A` and any new file.
3. Design everything to scale from 3 routes to about 54 without code changes. **Never hard-code route codes, names or coordinates.**
4. A file that cannot be parsed (no usable line) must not crash the app. Skip it, and list it in the validation report.
5. Show data provenance in an About sheet, and a "Covered routes: N of about 54" indicator.

### Validation script

`npm run validate:data` reads the folder and prints a clear report: files parsed, route code and name, number of points, computed length in km, duplicate codes, files that do not match the filename convention, coordinates outside Iligan City's bounding box (flag any point far from Iligan, such as default markers placed elsewhere), lines with segments longer than about 500 m, and unparsable files. It never modifies files.

## 4. Fares

Fares are configurable, never hard-coded:
- `fares.json` has `base_fare`, `base_distance_km`, `per_km_rate`, `rounding`, and discount percents for Regular, Student, Senior and PWD. Seed obviously marked placeholders. I will verify real values.
- Support `observed_fare` per route (regular and student) for fares riders actually pay. When present, show it as "Reported fare" with its date. Otherwise show "Estimated fare".
- Fare for a ride = f(distance along the route line between the board and alight points).
- Show a persistent, quiet "Fares are estimates" note.

## 4b. Requirements added after review (apply throughout)

1. **Fares are placeholders.** `data/fares.json` has `"placeholder": true` and a note "unverified, replace with real LTFRB values". The UI says "Estimated" unless an `observed_fare` exists, and never presents the numbers as official.
2. **Place search ("Where to?")** uses a free geocoder (Photon by Komoot, or Nominatim with the required attribution), debounced (300 ms), limited to Iligan City's bounding box. A dropped pin is always available as a fallback because OSM may not know every landmark. Geolocation needs HTTPS or localhost, so show a clear message when it is blocked.
3. **Contrast:** AA everywhere. The light gray `#8E8E93` is for disabled or decorative elements only, never for essential text.
4. **Map style button:** toggles between the Apple-style light map and a muted gray map. No satellite imagery.
5. **Self-overlapping lines:** many route files go out and back along the same road. Search treats routes as two-way, projection onto the line must handle a line that overlaps itself, and there is a unit test for it.
6. **Loader:** when a file has several line pieces, order and stitch them by endpoint proximity (flipping pieces as needed), and have `validate:data` report any gap over 100 m.
7. **Verification status** comes only from `data/routes-meta.json`, never from the code.

## 5. Search logic (no stop data needed)

A plain tested module (`lib/find-rides.ts`):
- Input: origin and destination coordinates.
- For each route with geometry, project both points onto the line. A route is a candidate if both points are within a configurable corridor (default 300 m) of the line **and** the origin's position along the line comes before the destination's in the route's direction. If the route is a loop or two-way, allow both directions.
- Ride distance = distance along the line between the projections. Walking distance = distance from each point to its projection.
- Rank by total walking distance, then ride distance. Return up to 5 results with route badge, walk to board, ride distance, walk from alight, and fare.
- "No jeep found" state with a helpful message, never an error.
- Transfers are out of scope in v1. Leave a clear extension point and mention it in the README as future work.

## 6. Screens and interaction

The map is always full screen behind everything.

- **Home**: a bottom sheet (mobile) or floating left panel (desktop, about 380 px) with a "Where to?" search field and below it the route list. The mobile sheet has three heights (peek, half, full) and drags smoothly. A small floating chip shows "Fares are estimates" and opens the About sheet. Floating right-hand controls: locate me and zoom.
- **Route list**: searchable by code or name; filter chips for zone. Each row has a route code badge, name, terminals and a verified indicator.
- **Route detail**: the route drawn on the map with start and end markers, camera fitted. The sheet shows code, name, terminals, source and verification, and a **Fare** section: full-route fare per discount category, plus an interactive board and alight selector (tap two points on the line, or drag two handles) that shows the fare between them.
- **Search results**: option cards, then drawing the chosen ride on the map with dashed walking segments.
- **About**: data sources and dates, limitations, how fares are estimated, a "Report a correction" link (GitHub issues or mailto for v1), and a note that routes may change.

Deep links: `/routes/6B`, `/trip?from=...&to=...`.

## 7. Design direction (most important)

Goal: calm, restrained, trustworthy, like Apple Maps or a well-made municipal transit app. It must **not** look AI-generated.

**Do:**
- A neutral gray palette and **one** accent color. All colors, spacing, radii, type sizes and shadows are design tokens. Light theme first.
- One sans family (Inter or similar), 3 to 4 sizes, hierarchy through size and weight, tabular figures for fares and distances.
- 4/8 px spacing, one corner radius (14 px for sheets, 8 px for controls), 1 px hairline borders, one soft shadow for floating surfaces.
- Route colors from a small colorblind-safe set, always paired with the route code so color is never the only signal.
- Real states: skeleton loaders, empty states with one useful sentence, error and disabled states, visible focus rings.
- Accessible: AA contrast, keyboard use, labeled inputs, 44 px touch targets, a list alternative to the map.
- Copy: short, plain, sentence case.

**Do not:**
- No gradients, glows, blobs, purple AI-style palettes, or marketing hero sections.
- No emojis or decorative illustrations. No cards nested inside cards. No giant pills.
- No placeholder copy ("Lorem ipsum", "Welcome to our amazing app").
- No layout-shifting hover effects. Motion is minimal (150 ms), except sheet drag and map camera.

The first screen is the working map, not a landing page.

## 7b. Map look and layout (match Apple Maps' style)

I want the map to look like Apple Maps' light style. Do **not** use Apple's map or MapKit. Recreate the look with MapLibre and a custom style:

- **Base style:** start from a free OpenFreeMap style (Liberty or Positron) and restyle it in a copy of the style JSON stored in `public/map-style.json`. Keep all colors in one place.
- **Colors (starting values, tune by eye):** land warm off-white (`#f3f1ec`), parks and green areas soft green (`#d6ebbf`), water soft blue (`#b6dcf2`), buildings barely visible, minor roads white, main roads white with a thin gray casing or a pale amber for primary roads, labels dark gray with a soft white halo.
- **Typography on the map:** one sans family, bold for city and district names, regular for streets. Fewer labels at low zoom, no label collisions.
- **Points of interest:** small, muted, only a few categories (schools, hospitals, malls, terminals, markets). No clutter.
- **Route lines:** 5 px, rounded caps and joins, a 1.5 px white casing so the line stands out on the map, slightly transparent when not selected. The selected route is solid and others fade.
- **Layout like the reference screenshot:**
  - Full-screen map with no top bar.
  - A rounded bottom sheet with a small drag handle and a search field ("Search Jeeptify") with a mic-style icon slot on the right.
  - A small rounded chip in the top-left corner ("Fares are estimates") that expands into a compact card.
  - A small vertical floating control pill on the right with "map style" and "locate me" buttons.
  - Translucent, softly blurred surfaces for the sheet and chip, but only where text stays AA-contrast. Otherwise use a solid surface.


### Route colors and overlap (required)

- **Every route gets a vivid, distinct color, whether verified or not.** Never use gray for an unverified route. Verification is shown only by the small "Verified" or "Unverified" pill. Suggested palette (cycle it, assign by route code so a route keeps its color): `#0A84FF`, `#FF6B00`, `#00B050`, `#E6007E`, `#7B3FE4`, `#00B8D4`, `#FFB300`, `#D50000`. Every line has a white casing, and the code badge always carries the same color.
- **Routes share roads.** Where lines overlap, draw each route in its own lane using MapLibre's `line-offset` (a few pixels, scaled with zoom), so they sit side by side like a transit map. The offset is visual only and must never change the data, projections, distances or search.
- **The selected route is drawn on top, solid. Others are faded** (lower opacity). With nothing selected, all routes are shown in full color.
- **The base map must render.** Streets, water, parks and place names must be visible at city zoom, with the route lines on top. A blank background with only route lines is a bug. Verify in the browser console that style, glyphs and tiles load, and fix failures.

## 8. Code quality

- Pure functions for geometry, fare and search. Small typed components. No `any`.
- Tunable values in `config.ts` (corridor radius, map defaults).
- Unit tests: haversine and projection onto a line, distance along line, fare calculation, search (forward ride, wrong direction, loop route, out of corridor, no result).
- README: setup, how to add a route (drop a `(CODE) Name.geojson` file in the routes folder), data validation, how search works, source citations, known limitations.
- Meaningful commits per phase.

## 9. Phases (two weeks)

1. **Plan** (no code). Wait for approval.
2. **Foundation**: setup, tokens, full-screen map, draggable sheet, data loader for the GeoJSON folder, validation script, routes 5A, 6B and 6C from the folder.
3. **Feature 1**: route list, detail, drawing, fare section.
4. **Data robustness**: tolerant GeoJSON parsing, metadata file, handle new files as I add them, validation report.
5. **Feature 2**: search module with tests, UI, results on map.
6. **Polish**: accessibility, empty and error states, About sheet, README, testing on a phone.

## 10. Definition of done

- On a phone-sized screen with no horizontal scroll: I can open the route list, pick `6B` or `6C`, see it on the map, and see fares, including the fare between two chosen points.
- Searching between two places on the pilot routes returns the right jeep and fare.
- Every screen follows section 7. Tests pass. No invented data is shown as real, and unverified data is labeled.

export const APP_CONFIG = {
  appName: 'Jeeptify',
  city: 'Iligan City',
  // Geocoder / map search bounding box: [minLng, minLat, maxLng, maxLat]
  iliganBBox: [124.16, 8.12, 124.36, 8.32] as [number, number, number, number],
  // Tolerant validation bounding box for Iligan City & surrounding barangays: [minLng, minLat, maxLng, maxLat]
  iliganValidationBBox: [123.9, 7.9, 124.5, 8.5] as [number, number, number, number],
  defaultCenter: [124.244, 8.228] as [number, number],
  defaultZoom: 13.5,
  minZoom: 11,
  maxZoom: 18,
  searchCorridorMeters: 300,
  maxStitchGapMeters: 50, // Warn if gap between merged line pieces > 50m
  maxSegmentLengthMeters: 500, // Warn if single segment > 500m
  minRouteLengthKm: 0.5, // Warn if route < 500m
  maxPointDensityPerKm: 250, // Warn if point density > 250 pts/km
  defaultFareRuleId: 'default',
  pilotRoutes: ['6B', '6C', '5A'],
  geocoder: {
    provider: 'Photon (OpenStreetMap data)',
    url: 'https://photon.komoot.io/api/',
    attribution: 'Search results powered by OpenStreetMap contributors via Photon',
    debounceMs: 300,
  },
  colors: {
    // Vivid, distinct palette from spec v5 (never use gray for routes)
    routePalettes: [
      '#0A84FF', // Vivid Blue
      '#FF6B00', // Vivid Orange
      '#00B050', // Vivid Green
      '#E6007E', // Magenta
      '#7B3FE4', // Purple
      '#00B8D4', // Cyan
      '#FFB300', // Amber
      '#D50000', // Red
    ],
  },
};

/**
 * Deterministic color assignment by route code so a route keeps its color
 * across badges and map lines.
 */
export function getRouteColor(code: string): string {
  const charCodeSum = code
    .toUpperCase()
    .split('')
    .reduce((acc, char) => acc + char.charCodeAt(0), 0);
  const colorIndex = charCodeSum % APP_CONFIG.colors.routePalettes.length;
  return APP_CONFIG.colors.routePalettes[colorIndex];
}

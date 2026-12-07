export type LngLat = [number, number]; // [longitude, latitude]

export interface ObservedFare {
  regular: number;
  student: number;
  date: string;
}

export interface RouteMeta {
  code?: string;
  name?: string;
  group?: string | null;
  color?: string | null;
  zone?: string | null;
  terminals?: [string, string] | null;
  status?: 'operating' | 'suspended' | 'unknown';
  source?: string;
  oneWay?: boolean;
  verified?: boolean;
  verifiedOn?: string | null;
  last_verified?: string | null;
  fareRuleId?: string | null;
  observed_fare?: ObservedFare | null;
  landmarks?: string[];
  notes?: string | null;
}

export interface DirectoryRouteEntry {
  code: string;
  name: string;
  group: string;
}

export interface Route {
  code: string;
  name: string;
  filename: string;
  coordinates: LngLat[];
  /** Individual line segments for rendering (prevents fake straight jump lines across gaps) */
  displaySegments?: LngLat[][];
  lengthKm: number;
  twoWay: boolean;
  group: string;
  color: string;
  zone: string;
  terminals: [string, string] | null;
  status: 'operating' | 'suspended' | 'unknown';
  source: string;
  verified: boolean;
  lastVerified: string | null;
  fareRuleId: string;
  observedFare: ObservedFare | null;
  landmarks: string[];
  notes: string | null;
  gapWarnings?: string[];
  warnings?: string[];
}

export interface FareDiscounts {
  regular: number;
  student: number;
  senior: number;
  pwd: number;
}

export interface FareConfig {
  placeholder: boolean;
  note: string;
  base_fare: number;
  base_distance_km: number;
  per_km_rate: number;
  rounding: string;
  discounts: FareDiscounts;
}

export interface FareCalculationResult {
  isEstimated: boolean;
  isObserved: boolean;
  observedDate?: string;
  distanceKm: number;
  regular: number;
  student: number;
  senior: number;
  pwd: number;
}

export interface PointProjection {
  projectedPoint: LngLat;
  distanceMeters: number;
  segmentIndex: number;
  fractionAlongSegment: number;
  distanceAlongLineKm: number;
}

export interface RetraceStretch {
  lengthMeters: number;
  start: LngLat;
  end: LngLat;
}

export type ValidationStatus = 'OK' | 'WARNING' | 'ERROR';

export interface RouteValidationReport {
  filename: string;
  code: string | null;
  name: string | null;
  validFilename: boolean;
  parsed: boolean;
  status: ValidationStatus;
  pointCount: number;
  lengthKm: number;
  outsideBBox: boolean;
  longSegments: number; // segments > 500m
  gapWarnings: string[];
  retraceStretches: RetraceStretch[];
  nonLineFeatures: string[];
  pointDensityPerKm: number;
  duplicateCode: boolean;
  reasons: string[];
  errorMessage?: string;
}

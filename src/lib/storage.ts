import { LngLat } from './types';

export type SavedPlaceSlot = 'home' | 'school' | 'work';

export interface SavedPlace {
  slot: SavedPlaceSlot;
  label: string;
  coordinates: LngLat;
}

export interface RecentTrip {
  id: string;
  origin: LngLat;
  originLabel: string;
  destination: LngLat;
  destinationLabel: string;
  timestamp: number;
  routeCodes?: string[];
  estimatedFare?: number | null;
}

export interface CommuteStats {
  totalTrips: number;
  topRoutes: Array<{ code: string; count: number }>;
  averageFare: number | null;
  estimatedWeeklySpend: number | null; // 10 rides/week (5 round trips)
}

const KEYS = {
  favorites: 'jeeptify:favorite-routes',
  savedPlaces: 'jeeptify:saved-places',
  recentTrips: 'jeeptify:recent-trips',
} as const;

const MAX_RECENT_TRIPS = 5;

function safeGet<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeSet<T>(key: string, value: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota or privacy mode errors
  }
}

// ── Favorite Routes ────────────────────────────────────────────────────

export function loadFavoriteRouteCodes(): string[] {
  const list = safeGet<unknown>(KEYS.favorites, []);
  if (!Array.isArray(list)) return [];
  return list.filter((x): x is string => typeof x === 'string').map((c) => c.toUpperCase());
}

export function toggleFavoriteRouteCode(code: string): string[] {
  const upper = code.trim().toUpperCase();
  const current = loadFavoriteRouteCodes();
  const next = current.includes(upper)
    ? current.filter((c) => c !== upper)
    : [...current, upper];
  safeSet(KEYS.favorites, next);
  return next;
}

// ── Saved Places (Home / School / Work) ────────────────────────────────

export function loadSavedPlaces(): SavedPlace[] {
  const list = safeGet<unknown>(KEYS.savedPlaces, []);
  if (!Array.isArray(list)) return [];
  return list.filter((item): item is SavedPlace => {
    if (!item || typeof item !== 'object') return false;
    const rec = item as Record<string, unknown>;
    return (
      (rec.slot === 'home' || rec.slot === 'school' || rec.slot === 'work') &&
      typeof rec.label === 'string' &&
      Array.isArray(rec.coordinates) &&
      rec.coordinates.length === 2
    );
  });
}

export function savePlace(place: SavedPlace): SavedPlace[] {
  const current = loadSavedPlaces().filter((p) => p.slot !== place.slot);
  const next = [...current, place];
  safeSet(KEYS.savedPlaces, next);
  return next;
}

export function removeSavedPlace(slot: SavedPlaceSlot): SavedPlace[] {
  const next = loadSavedPlaces().filter((p) => p.slot !== slot);
  safeSet(KEYS.savedPlaces, next);
  return next;
}

// ── Recent Trips ───────────────────────────────────────────────────────

export function loadRecentTrips(): RecentTrip[] {
  const list = safeGet<unknown>(KEYS.recentTrips, []);
  if (!Array.isArray(list)) return [];
  return list
    .filter((item): item is RecentTrip => {
      if (!item || typeof item !== 'object') return false;
      const rec = item as Record<string, unknown>;
      return (
        typeof rec.id === 'string' &&
        Array.isArray(rec.origin) &&
        Array.isArray(rec.destination) &&
        typeof rec.originLabel === 'string' &&
        typeof rec.destinationLabel === 'string'
      );
    })
    .slice(0, MAX_RECENT_TRIPS);
}

export function addRecentTrip(
  origin: LngLat,
  originLabel: string | null,
  destination: LngLat,
  destinationLabel: string | null,
  routeCodes?: string[],
  estimatedFare?: number | null
): RecentTrip[] {
  const oLabel =
    originLabel?.trim() || `${origin[1].toFixed(4)}, ${origin[0].toFixed(4)}`;
  const dLabel =
    destinationLabel?.trim() ||
    `${destination[1].toFixed(4)}, ${destination[0].toFixed(4)}`;
  const id = `${origin[0].toFixed(4)},${origin[1].toFixed(4)}->${destination[0].toFixed(4)},${destination[1].toFixed(4)}`;

  const current = loadRecentTrips().filter((t) => t.id !== id);
  const next: RecentTrip[] = [
    {
      id,
      origin,
      originLabel: oLabel,
      destination,
      destinationLabel: dLabel,
      timestamp: Date.now(),
      routeCodes,
      estimatedFare,
    },
    ...current,
  ].slice(0, MAX_RECENT_TRIPS);

  safeSet(KEYS.recentTrips, next);
  return next;
}

export function clearRecentTrips(): void {
  safeSet(KEYS.recentTrips, []);
}

/**
 * Computes local commute summary stats from saved recent trips.
 */
export function computeCommuteStats(trips: RecentTrip[]): CommuteStats {
  const counts = new Map<string, number>();
  let fareSum = 0;
  let fareCount = 0;

  for (const t of trips) {
    if (Array.isArray(t.routeCodes)) {
      for (const code of t.routeCodes) {
        const upper = code.toUpperCase();
        counts.set(upper, (counts.get(upper) ?? 0) + 1);
      }
    }
    if (typeof t.estimatedFare === 'number' && Number.isFinite(t.estimatedFare)) {
      fareSum += t.estimatedFare;
      fareCount++;
    }
  }

  const topRoutes = Array.from(counts.entries())
    .map(([code, count]) => ({ code, count }))
    .sort((a, b) => b.count - a.count || a.code.localeCompare(b.code))
    .slice(0, 4);

  const averageFare = fareCount > 0 ? Number((fareSum / fareCount).toFixed(2)) : null;
  const estimatedWeeklySpend =
    averageFare !== null ? Number((averageFare * 10).toFixed(2)) : null;

  return {
    totalTrips: trips.length,
    topRoutes,
    averageFare,
    estimatedWeeklySpend,
  };
}

import rawFares from '../../data/fares.json';

export type PassengerCategory = 'regular' | 'student' | 'senior' | 'pwd';

export interface RouteFareEntry {
  regular: number;
  student: number;
  senior: number;
  pwd: number;
}

export type RouteFaresTable = Record<string, RouteFareEntry>;

function parseFaresTable(raw: unknown): RouteFaresTable {
  const table: RouteFaresTable = {};
  if (!raw || typeof raw !== 'object') return table;

  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (key.startsWith('_')) continue;
    if (!val || typeof val !== 'object') continue;
    const entry = val as Record<string, unknown>;
    if (
      typeof entry.regular === 'number' &&
      typeof entry.student === 'number' &&
      typeof entry.senior === 'number' &&
      typeof entry.pwd === 'number'
    ) {
      table[key.trim().toUpperCase()] = {
        regular: entry.regular,
        student: entry.student,
        senior: entry.senior,
        pwd: entry.pwd,
      };
    }
  }
  return table;
}

export const ROUTE_FARES: RouteFaresTable = parseFaresTable(rawFares);

/**
 * Returns the flat fare entry (regular, student, senior, pwd) for a route code,
 * or null if the route has no fare entry (never guesses).
 */
export function getRouteFareEntry(
  routeCode: string,
  faresTable: RouteFaresTable = ROUTE_FARES
): RouteFareEntry | null {
  const normalized = routeCode.trim().toUpperCase();
  return faresTable[normalized] ?? null;
}

/**
 * Returns the flat fare amount for a single route and passenger type,
 * or null if no fare entry exists.
 */
export function getRouteFlatFare(
  routeCode: string,
  passengerType: PassengerCategory = 'regular',
  faresTable: RouteFaresTable = ROUTE_FARES
): number | null {
  const entry = getRouteFareEntry(routeCode, faresTable);
  if (!entry) return null;
  return entry[passengerType];
}

/**
 * Sums flat fares across multiple trip legs.
 * Returns null if any leg is missing a fare entry.
 */
export function sumTripLegFares(
  routeCodes: string[],
  passengerType: PassengerCategory = 'regular',
  faresTable: RouteFaresTable = ROUTE_FARES
): number | null {
  let total = 0;
  for (const code of routeCodes) {
    const fare = getRouteFlatFare(code, passengerType, faresTable);
    if (fare === null) return null;
    total += fare;
  }
  return total;
}

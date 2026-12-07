import defaultFares from '../../data/fares.json';
import { FareCalculationResult, FareConfig, ObservedFare } from './types';

export const FARE_CONFIG: FareConfig = defaultFares as FareConfig;

/**
 * Calculates fare for a given ride distance in kilometers.
 * Handles rounding (e.g. ceil to nearest 0.50), discount rates, and observed fare priority.
 */
export function calculateFare(
  distanceKm: number,
  observedFare?: ObservedFare | null,
  config: FareConfig = FARE_CONFIG
): FareCalculationResult {
  const safeDistance = Math.max(0, distanceKm);

  // If observed fare is provided and distance is roughly full route (or default),
  // observed fare can be reported.
  const hasObserved = Boolean(observedFare && observedFare.regular > 0);

  // Base fare calculation
  let regularFare = config.base_fare;

  if (safeDistance > config.base_distance_km) {
    const extraDistance = safeDistance - config.base_distance_km;
    const rawExtraFare = extraDistance * config.per_km_rate;

    if (config.rounding === 'ceil_0.50') {
      const roundedExtra = Math.ceil(rawExtraFare * 2) / 2;
      regularFare += roundedExtra;
    } else {
      regularFare += Math.ceil(rawExtraFare);
    }
  }

  // Calculate discounts (student, senior, PWD: 20% off regular, rounded to 0.50 or nearest cent)
  const calcDiscounted = (discountRate: number): number => {
    const discounted = regularFare * (1 - discountRate);
    return Math.ceil(discounted * 2) / 2; // Ceil to 0.50 standard PH jeepney fare step
  };

  const studentFare = hasObserved && observedFare?.student
    ? observedFare.student
    : calcDiscounted(config.discounts.student);

  const regularFinal = hasObserved && observedFare?.regular
    ? observedFare.regular
    : regularFare;

  return {
    isEstimated: !hasObserved,
    isObserved: hasObserved,
    observedDate: observedFare?.date,
    distanceKm: Number(safeDistance.toFixed(2)),
    regular: regularFinal,
    student: studentFare,
    senior: calcDiscounted(config.discounts.senior),
    pwd: calcDiscounted(config.discounts.pwd),
  };
}

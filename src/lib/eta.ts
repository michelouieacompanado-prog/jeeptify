export interface EtaRange {
  minMinutes: number;
  maxMinutes: number;
  label: string;
}

const WALK_M_PER_MIN = 75; // ~4.5 km/h walking speed
const JEEP_FAST_KMH = 22; // light city traffic
const JEEP_SLOW_KMH = 13; // moderate/heavy city traffic
const MIN_WAIT_PER_LEG = 2;
const MAX_WAIT_PER_LEG = 5;

/**
 * Estimates a realistic city jeepney travel time range (in minutes)
 * from walking distance, ride distance, and number of jeep legs.
 */
export function estimateTripEta(
  totalRideKm: number,
  totalWalkMeters: number,
  legCount: number = 1
): EtaRange {
  const safeRide = Math.max(0, totalRideKm);
  const safeWalk = Math.max(0, totalWalkMeters);
  const legs = Math.max(1, legCount);

  const walkMin = safeWalk / WALK_M_PER_MIN;
  const rideMinFast = (safeRide / JEEP_FAST_KMH) * 60;
  const rideMinSlow = (safeRide / JEEP_SLOW_KMH) * 60;

  const minMinutes = Math.max(
    2,
    Math.round(walkMin + rideMinFast + legs * MIN_WAIT_PER_LEG)
  );
  const maxMinutes = Math.max(
    minMinutes + 2,
    Math.round(walkMin + rideMinSlow + legs * MAX_WAIT_PER_LEG)
  );

  return {
    minMinutes,
    maxMinutes,
    label: `~${minMinutes}–${maxMinutes} min`,
  };
}

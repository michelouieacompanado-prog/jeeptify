'use client';

import React from 'react';
import { TripResult, SearchStatus } from '@/lib/find-rides';
import { estimateTripEta } from '@/lib/eta';
import { Badge } from '@/components/ui/Badge';
import { ArrowRight, AlertCircle, Loader2, ChevronRight, CloudRain } from 'lucide-react';

interface SearchResultsProps {
  status: SearchStatus;
  trips: TripResult[];
  isSearching: boolean;
  isRaining?: boolean;
  weatherLabel?: string | null;
  selectedIndex: number | null;
  onSelect: (index: number) => void;
  onClear: () => void;
}

function formatPeso(amount: number): string {
  return `₱${amount.toFixed(2)}`;
}

function transferLabel(transfers: number): string {
  if (transfers === 0) return 'Direct';
  if (transfers === 1) return '1 transfer';
  return `${transfers} transfers`;
}

export function SearchResults({
  status,
  trips,
  isSearching,
  isRaining = false,
  weatherLabel = null,
  selectedIndex,
  onSelect,
  onClear,
}: SearchResultsProps) {
  if (isSearching) {
    return (
      <div className="px-1 py-2 space-y-2.5" aria-label="Finding jeepney routes">
        <div className="flex items-center gap-2 px-1 text-xs text-transit-secondary">
          <Loader2 className="w-3.5 h-3.5 animate-spin text-accent" />
          <span>Finding jeepney routes...</span>
        </div>
        {[0, 1].map((idx) => (
          <div
            key={idx}
            className="glass-card rounded-[14px] border p-3.5 space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="h-6 w-10 rounded-badge shimmer-bar" />
                <div className="h-6 w-10 rounded-badge shimmer-bar" />
              </div>
              <div className="h-5 w-14 rounded-full shimmer-bar" />
            </div>
            <div className="h-3 w-3/4 rounded-full shimmer-bar" />
          </div>
        ))}
      </div>
    );
  }

  if (status !== 'ok' || trips.length === 0) {
    const message =
      status === 'too_close'
        ? 'Origin and destination are very close. You can walk directly.'
        : status === 'outside_bounds'
        ? 'One or both points are outside Iligan City.'
        : status === 'no_origin_route'
        ? 'No jeepney route passes near your origin.'
        : status === 'no_dest_route'
        ? 'No jeepney route passes near your destination.'
        : status === 'no_both_route'
        ? 'No jeepney route passes near your origin or destination.'
        : 'No jeepney route found between these places. Try a nearby landmark.';

    return (
      <div className="px-4 py-6 text-center space-y-2.5">
        <AlertCircle className="w-6 h-6 text-transit-secondary mx-auto" />
        <p className="text-sm font-semibold text-transit-text">
          {status === 'too_close' ? 'Short walk' : 'No route found'}
        </p>
        <p className="text-xs text-transit-secondary leading-relaxed">
          {message}
        </p>
        <button
          type="button"
          onClick={onClear}
          className="mt-2 px-4 min-h-[40px] rounded-control text-xs font-medium text-accent border border-black/[0.08] hover:bg-black/[0.03]"
        >
          Try another search
        </button>
      </div>
    );
  }

  return (
    <div className="px-1 py-2 space-y-2.5">
      <div className="flex items-center justify-between px-1">
        <p className="text-xs text-transit-secondary font-medium">
          {trips.length < 3
            ? `${trips.length} trip${trips.length === 1 ? '' : 's'} found`
            : 'Best 3 trips'}
        </p>
        <button
          type="button"
          onClick={onClear}
          className="text-xs font-medium text-accent hover:underline"
        >
          New search
        </button>
      </div>

      {isRaining && (
        <div className="flex items-start gap-2 px-3 py-2 rounded-[11px] bg-sky-50/90 border border-sky-200/80 text-sky-900 text-[11px] leading-snug">
          <CloudRain className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" aria-hidden />
          <span>
            <strong>{weatherLabel ?? 'Rain'} in Iligan</strong> — allow extra
            time for walking transfers and slower traffic.
          </span>
        </div>
      )}

      <div className="space-y-2">
        {trips.map((trip, i) => {
          const isSelected = selectedIndex === i;
          const eta = estimateTripEta(
            trip.totalRideKm,
            trip.totalWalkMeters,
            trip.legs.length
          );
          return (
            <button
              key={trip.id}
              type="button"
              onClick={() => onSelect(i)}
              className={`w-full text-left rounded-[14px] border p-3 transition min-h-[64px] ${
                isSelected
                  ? 'border-accent bg-accent/5 ring-1 ring-accent/20'
                  : 'border-black/[0.08] bg-white/85 hover:bg-white'
              }`}
              aria-pressed={isSelected}
            >
              {/* Route sequence badges + transfer pill */}
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1 flex-wrap">
                  {trip.legs.map((leg, idx) => (
                    <React.Fragment key={`${leg.routeCode}-${idx}`}>
                      {idx > 0 && (
                        <ArrowRight className="w-3 h-3 text-transit-secondary" />
                      )}
                      <Badge
                        code={leg.routeCode}
                        color={leg.routeColor}
                        size="sm"
                      />
                    </React.Fragment>
                  ))}
                </div>

                <span className="text-[11px] font-medium text-transit-secondary bg-black/[0.04] px-2 py-0.5 rounded-full shrink-0">
                  {transferLabel(trip.transfers)}
                </span>
              </div>

              {/* Fare + Ride km + Walk + Arrow */}
              <div className="flex items-center justify-between">
                <div className="flex items-baseline gap-1.5">
                  {trip.totalFare !== null ? (
                    <>
                      <span className="text-sm font-bold font-mono tabular-nums text-transit-text">
                        {formatPeso(trip.totalFare)}
                      </span>
                      <span className="text-[11px] text-transit-secondary">
                        Estimated fare
                      </span>
                    </>
                  ) : (
                    <span className="text-xs font-medium text-transit-secondary">
                      Fare not available
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 text-xs text-transit-secondary font-mono tabular-nums">
                  <span className="font-sans font-semibold text-transit-text">
                    {eta.label}
                  </span>
                  <span>·</span>
                  <span>walk {trip.totalWalkMeters} m</span>
                  <ChevronRight className="w-4 h-4" />
                </div>
              </div>
            </button>
          );
        })}
      </div>

      <p className="text-[10px] text-transit-secondary text-center pt-1">
        Tap a trip for step-by-step directions. Fares are estimates.
      </p>
    </div>
  );
}

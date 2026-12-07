import React from 'react';
import { DirectoryRouteEntry, Route } from '@/lib/types';
import { Badge } from '@/components/ui/Badge';
import { getRouteColor } from '@/lib/config';
import { ChevronRight } from 'lucide-react';

interface RouteCardProps {
  entry: DirectoryRouteEntry;
  mappedRoute: Route | null;
  isSelected: boolean;
  onSelect: () => void;
}

export function RouteCard({
  entry,
  mappedRoute,
  isSelected,
  onSelect,
}: RouteCardProps) {
  const isMapped = Boolean(mappedRoute);
  const routeColor = mappedRoute
    ? mappedRoute.color || getRouteColor(entry.code)
    : '#9CA3AF';

  return (
    <button
      type="button"
      onClick={onSelect}
      className={`w-full text-left px-3.5 py-3 transition-colors duration-150 flex items-center justify-between gap-3 min-h-[58px] active:bg-black/[0.05] ${
        !isMapped
          ? 'opacity-60 bg-black/[0.015] hover:bg-black/[0.03]'
          : isSelected
          ? 'bg-accent/[0.06]'
          : 'bg-transparent hover:bg-black/[0.025]'
      }`}
      style={
        isMapped && isSelected
          ? { boxShadow: `inset 3px 0 0 ${routeColor}` }
          : undefined
      }
      aria-pressed={isSelected}
    >
      <div className="flex items-center gap-3 min-w-0">
        <Badge code={entry.code} color={routeColor} size="md" />

        <div className="min-w-0 flex-1">
          <span className="font-semibold text-[14px] tracking-[-0.01em] text-transit-text truncate block">
            {mappedRoute?.name ?? entry.name}
          </span>
          {!isMapped && (
            <span className="text-xs text-transit-secondary block mt-0.5">
              No data available yet
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {isMapped && mappedRoute && (
          <span className="text-xs font-mono tabular-nums text-transit-secondary">
            {mappedRoute.lengthKm.toFixed(1)} km
          </span>
        )}
        <ChevronRight className="w-4 h-4 text-transit-tertiary" />
      </div>
    </button>
  );
}

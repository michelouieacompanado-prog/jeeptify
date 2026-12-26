import React from 'react';
import { DirectoryRouteEntry, Route } from '@/lib/types';
import { Badge } from '@/components/ui/Badge';
import { getRouteColor } from '@/lib/config';
import { ChevronRight, Star } from 'lucide-react';

interface RouteCardProps {
  entry: DirectoryRouteEntry;
  mappedRoute: Route | null;
  isSelected: boolean;
  isFavorite?: boolean;
  distanceMeters?: number;
  onToggleFavorite?: () => void;
  onHover?: (route: Route | null) => void;
  onSelect: () => void;
}

export function RouteCard({
  entry,
  mappedRoute,
  isSelected,
  isFavorite = false,
  distanceMeters,
  onToggleFavorite,
  onHover,
  onSelect,
}: RouteCardProps) {
  const isMapped = Boolean(mappedRoute);
  const routeColor = mappedRoute
    ? mappedRoute.color || getRouteColor(entry.code)
    : '#9CA3AF';

  return (
    <div
      onMouseEnter={() => mappedRoute && onHover?.(mappedRoute)}
      onMouseLeave={() => onHover?.(null)}
      className={`flex items-center transition-colors duration-150 ${
        !isMapped
          ? 'opacity-60 bg-black/[0.015]'
          : isSelected
          ? 'bg-accent/[0.06]'
          : 'bg-transparent hover:bg-black/[0.025]'
      }`}
      style={
        isMapped && isSelected
          ? { boxShadow: `inset 3px 0 0 ${routeColor}` }
          : undefined
      }
    >
      <button
        type="button"
        onClick={onSelect}
        className="flex-1 min-w-0 text-left pl-3.5 pr-1 py-3 flex items-center justify-between gap-3 min-h-[58px] active:bg-black/[0.05]"
        aria-pressed={isSelected}
      >
        <div className="flex items-center gap-3 min-w-0">
          <Badge code={entry.code} color={routeColor} size="md" />

          <div className="min-w-0 flex-1">
            <span className="font-semibold text-[14px] tracking-[-0.01em] text-transit-text truncate block">
              {mappedRoute?.name ?? entry.name}
            </span>
            {!isMapped ? (
              <span className="text-xs text-transit-secondary block mt-0.5">
                No data available yet
              </span>
            ) : typeof distanceMeters === 'number' ? (
              <span className="text-xs text-accent font-medium block mt-0.5 tabular-nums">
                {distanceMeters} m away
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {isMapped && mappedRoute && (
            <span className="text-xs font-mono tabular-nums text-transit-secondary">
              {mappedRoute.lengthKm.toFixed(1)} km
            </span>
          )}
          <ChevronRight className="w-4 h-4 text-transit-tertiary" />
        </div>
      </button>

      {isMapped && onToggleFavorite && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleFavorite();
          }}
          aria-label={
            isFavorite
              ? `Remove ${entry.code} from favorites`
              : `Add ${entry.code} to favorites`
          }
          aria-pressed={isFavorite}
          className="w-10 h-11 flex items-center justify-center shrink-0 text-transit-tertiary hover:text-amber-500 transition-colors pr-1.5"
        >
          <Star
            className={`w-4 h-4 ${
              isFavorite ? 'fill-amber-400 text-amber-500' : ''
            }`}
          />
        </button>
      )}
    </div>
  );
}

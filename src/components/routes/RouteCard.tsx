import React from 'react';
import { Route } from '@/lib/types';
import { Badge } from '@/components/ui/Badge';
import { getRouteColor } from '@/lib/config';
import { CheckCircle2, ChevronRight } from 'lucide-react';

interface RouteCardProps {
  route: Route;
  isSelected: boolean;
  onSelect: () => void;
}

export function RouteCard({ route, isSelected, onSelect }: RouteCardProps) {
  const routeColor = route.color || getRouteColor(route.code);
  return (
    <button
      onClick={onSelect}
      className={`w-full text-left px-3.5 py-3 transition-colors duration-150 flex items-center justify-between gap-3 min-h-[60px] active:bg-black/[0.05] ${
        isSelected ? 'bg-accent/[0.06]' : 'bg-transparent hover:bg-black/[0.025]'
      }`}
      style={
        isSelected
          ? { boxShadow: `inset 3px 0 0 ${routeColor}` }
          : undefined
      }
      aria-pressed={isSelected}
    >
      <div className="flex items-center gap-3 min-w-0">
        <Badge code={route.code} color={routeColor} size="md" />

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="font-semibold text-[14px] tracking-[-0.01em] text-transit-text truncate">
              {route.name}
            </span>
            {route.verified && (
              <CheckCircle2
                className="w-3.5 h-3.5 text-emerald-600 shrink-0"
                aria-label="Verified route"
              />
            )}
          </div>

          <div className="text-xs text-transit-secondary truncate mt-0.5 flex items-center gap-1.5">
            <span className="truncate">
              {route.terminals
                ? `${route.terminals[0]} ↔ ${route.terminals[1]}`
                : 'Iligan City Route'}
            </span>
            {!route.verified && (
              <span className="text-[11px] text-transit-tertiary shrink-0">
                · Unverified
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <span className="text-xs font-mono tabular-nums text-transit-secondary">
          {route.lengthKm.toFixed(1)} km
        </span>
        <ChevronRight className="w-4 h-4 text-transit-tertiary" />
      </div>
    </button>
  );
}

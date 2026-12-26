'use client';

import React, { useState, useMemo } from 'react';
import { Route } from '@/lib/types';
import { Badge } from '@/components/ui/Badge';
import { SukliHelper } from './SukliHelper';
import { getRouteFareEntry } from '@/lib/fares';
import { precomputeTransferGraph, TRANSFER_WALK_M } from '@/lib/find-rides';
import {
  ArrowLeft,
  Info,
  Share2,
  Check,
  Star,
  GitCompareArrows,
  X,
  Flag,
  QrCode,
} from 'lucide-react';

interface RouteDetailProps {
  route: Route;
  allRoutes?: Route[];
  compareRoute?: Route | null;
  onSelectCompareRoute?: (route: Route | null) => void;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  onReportIssue?: () => void;
  onOpenQr?: (title: string) => void;
  onBack: () => void;
}

function formatPeso(amount: number): string {
  return `₱${amount.toFixed(2)}`;
}

export function RouteDetail({
  route,
  allRoutes = [],
  compareRoute = null,
  onSelectCompareRoute,
  isFavorite = false,
  onToggleFavorite,
  onReportIssue,
  onOpenQr,
  onBack,
}: RouteDetailProps) {
  const fareEntry = getRouteFareEntry(route.code);
  const compareFareEntry = compareRoute
    ? getRouteFareEntry(compareRoute.code)
    : null;
  const [copied, setCopied] = useState(false);

  const otherRoutes = useMemo(
    () => allRoutes.filter((r) => r.code !== route.code),
    [allRoutes, route.code]
  );

  // Closest transfer point between route and compareRoute (within TRANSFER_WALK_M)
  const transferInfo = useMemo(() => {
    if (!compareRoute) return null;
    const graph = precomputeTransferGraph([route, compareRoute], TRANSFER_WALK_M);
    if (graph.nodes.length === 0) return { connected: false, minWalkM: null };
    const minWalkM = Math.min(...graph.nodes.map((n) => n.walkMeters));
    return { connected: true, minWalkM, count: graph.nodes.length };
  }, [route, compareRoute]);

  const handleShare = async () => {
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Jeeptify — (${route.code}) ${route.name}`,
          url,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard errors
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Sticky Top Navigation */}
      <div className="sticky top-0 z-10 -mx-1 px-1 py-0.5 flex items-center justify-between backdrop-blur-md rounded-control">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline min-h-[40px] pr-3 -ml-1"
          aria-label="Back to all routes"
        >
          <ArrowLeft className="w-4 h-4" />
          All routes
        </button>

        <div className="flex items-center gap-1.5">
          {onToggleFavorite && (
            <button
              type="button"
              onClick={onToggleFavorite}
              className="inline-flex items-center justify-center w-9 h-9 rounded-control bg-black/[0.05] hover:bg-black/[0.08] transition-colors text-transit-secondary hover:text-amber-500"
              aria-label={
                isFavorite
                  ? `Remove ${route.code} from favorites`
                  : `Add ${route.code} to favorites`
              }
              aria-pressed={isFavorite}
            >
              <Star
                className={`w-4 h-4 ${
                  isFavorite ? 'fill-amber-400 text-amber-500' : ''
                }`}
              />
            </button>
          )}
          {onOpenQr && (
            <button
              type="button"
              onClick={() => onOpenQr(`(${route.code}) ${route.name}`)}
              className="inline-flex items-center justify-center w-9 h-9 rounded-control bg-black/[0.05] hover:bg-black/[0.08] transition-colors text-transit-secondary hover:text-transit-text"
              aria-label="Show QR code for route"
              title="QR code"
            >
              <QrCode className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-transit-secondary hover:text-transit-text px-2.5 py-1.5 rounded-control bg-black/[0.05] hover:bg-black/[0.08] transition-colors min-h-[36px]"
            aria-label="Share route link"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Share2 className="w-3.5 h-3.5" />
                <span>Share</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Route Identity Hero Card */}
      <div className="glass-card relative overflow-hidden rounded-[16px] border p-3.5">
        <div
          aria-hidden
          className="absolute inset-x-0 top-0 h-[3px]"
          style={{ backgroundColor: route.color }}
        />
        <div className="flex items-start gap-3 pt-0.5">
          <Badge
            code={route.code}
            color={route.color}
            size="lg"
            className="mt-0.5 shrink-0"
          />
          <div className="min-w-0 flex-1">
            <h2 className="text-[17px] font-bold tracking-[-0.02em] text-transit-text leading-snug">
              {route.name}
            </h2>
            <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-mono tabular-nums font-medium bg-black/[0.05] text-transit-secondary">
                {route.lengthKm.toFixed(2)} km
              </span>
              {fareEntry && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-mono tabular-nums font-medium bg-black/[0.05] text-transit-secondary">
                  {formatPeso(fareEntry.regular)} reg · {formatPeso(fareEntry.student)} disc
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Landmarks ("Passes through") — hidden if empty or missing */}
      {route.landmarks && route.landmarks.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-transit-secondary">
            Passes through
          </h3>
          <div className="flex flex-wrap gap-1.5">
            {route.landmarks.map((landmark, idx) => (
              <span
                key={`${landmark}-${idx}`}
                className="text-xs text-transit-text bg-white/80 border border-black/[0.08] px-2.5 py-1 rounded-full"
              >
                {landmark}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Single Flat Fare Card */}
      <div className="glass-card rounded-[15px] border p-3.5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-transit-text">Fare</h3>
          <span className="text-[11px] font-medium text-transit-secondary bg-black/[0.04] px-2 py-0.5 rounded-full">
            Estimated fare
          </span>
        </div>

        {fareEntry ? (
          <div className="grid grid-cols-4 gap-2 text-center py-2 border-y border-black/[0.06]">
            <div>
              <div className="text-[11px] text-transit-secondary">Regular</div>
              <div className="text-sm font-semibold text-transit-text tabular-nums mt-0.5">
                {formatPeso(fareEntry.regular)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-transit-secondary">Student</div>
              <div className="text-sm font-semibold text-transit-text tabular-nums mt-0.5">
                {formatPeso(fareEntry.student)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-transit-secondary">Senior</div>
              <div className="text-sm font-semibold text-transit-text tabular-nums mt-0.5">
                {formatPeso(fareEntry.senior)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-transit-secondary">PWD</div>
              <div className="text-sm font-semibold text-transit-text tabular-nums mt-0.5">
                {formatPeso(fareEntry.pwd)}
              </div>
            </div>
          </div>
        ) : (
          <div className="py-3 text-center text-xs font-medium text-transit-secondary border-y border-black/[0.06]">
            Fare not available
          </div>
        )}

        <p className="flex items-start gap-1.5 text-[11px] text-transit-secondary leading-snug">
          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden />
          <span>
            Estimate only. The driver&apos;s collected fare and a valid ID decide
            the final amount.
          </span>
        </p>

        {fareEntry && <SukliHelper farePerRider={fareEntry.regular} />}
      </div>

      {/* Compare Two Routes */}
      {onSelectCompareRoute && otherRoutes.length > 0 && (
        <div className="glass-card rounded-[15px] border p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="compare-route-select"
              className="text-xs font-semibold text-transit-text flex items-center gap-1.5"
            >
              <GitCompareArrows className="w-3.5 h-3.5 text-accent" />
              Compare with route
            </label>
            {compareRoute && (
              <button
                type="button"
                onClick={() => onSelectCompareRoute(null)}
                className="text-[11px] text-transit-secondary hover:text-transit-text inline-flex items-center gap-0.5"
                aria-label="Clear route comparison"
              >
                <X className="w-3 h-3" />
                Clear
              </button>
            )}
          </div>

          <select
            id="compare-route-select"
            value={compareRoute?.code ?? ''}
            onChange={(e) => {
              const found =
                otherRoutes.find((r) => r.code === e.target.value) ?? null;
              onSelectCompareRoute(found);
            }}
            className="w-full h-9 px-2.5 rounded-[9px] border border-black/[0.1] bg-white text-xs text-transit-text focus:border-accent focus:outline-none"
          >
            <option value="">Select a route to overlay on map...</option>
            {otherRoutes.map((r) => (
              <option key={r.code} value={r.code}>
                ({r.code}) {r.name}
              </option>
            ))}
          </select>

          {compareRoute && (
            <div className="space-y-2 pt-1 text-xs">
              <div className="grid grid-cols-3 gap-2 py-2 border-y border-black/[0.06] items-center">
                <span className="text-transit-secondary">Metric</span>
                <div className="flex justify-center">
                  <Badge code={route.code} color={route.color} size="sm" />
                </div>
                <div className="flex justify-center">
                  <Badge
                    code={compareRoute.code}
                    color={compareRoute.color}
                    size="sm"
                  />
                </div>

                <span className="text-transit-secondary">Distance</span>
                <span className="text-center font-mono tabular-nums font-medium text-transit-text">
                  {route.lengthKm.toFixed(1)} km
                </span>
                <span className="text-center font-mono tabular-nums font-medium text-transit-text">
                  {compareRoute.lengthKm.toFixed(1)} km
                </span>

                <span className="text-transit-secondary">Regular</span>
                <span className="text-center font-mono tabular-nums font-medium text-transit-text">
                  {fareEntry ? formatPeso(fareEntry.regular) : 'N/A'}
                </span>
                <span className="text-center font-mono tabular-nums font-medium text-transit-text">
                  {compareFareEntry ? formatPeso(compareFareEntry.regular) : 'N/A'}
                </span>

                <span className="text-transit-secondary">Discounted</span>
                <span className="text-center font-mono tabular-nums text-transit-secondary">
                  {fareEntry ? formatPeso(fareEntry.student) : 'N/A'}
                </span>
                <span className="text-center font-mono tabular-nums text-transit-secondary">
                  {compareFareEntry ? formatPeso(compareFareEntry.student) : 'N/A'}
                </span>
              </div>

              {transferInfo && (
                <p className="text-[11px] text-transit-secondary">
                  {transferInfo.connected
                    ? `Transfer connection: ${transferInfo.count} spot(s) within ${TRANSFER_WALK_M} m (closest walk ~${transferInfo.minWalkM} m).`
                    : `No direct transfer within ${TRANSFER_WALK_M} m between ${route.code} and ${compareRoute.code}.`}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {/* Report Issue Link */}
      {onReportIssue && (
        <button
          type="button"
          onClick={onReportIssue}
          className="inline-flex items-center justify-center gap-1.5 text-xs font-medium text-transit-secondary hover:text-transit-text py-2 rounded-control hover:bg-black/[0.04] transition-colors"
        >
          <Flag className="w-3.5 h-3.5" />
          Report a route or fare issue
        </button>
      )}
    </div>
  );
}

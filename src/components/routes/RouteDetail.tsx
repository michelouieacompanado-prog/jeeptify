'use client';

import React, { useState } from 'react';
import { Route } from '@/lib/types';
import { Badge } from '@/components/ui/Badge';
import { getRouteFareEntry } from '@/lib/fares';
import { ArrowLeft, Info, Share2, Check, Star } from 'lucide-react';

interface RouteDetailProps {
  route: Route;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  onBack: () => void;
}

function formatPeso(amount: number): string {
  return `₱${amount.toFixed(2)}`;
}

export function RouteDetail({
  route,
  isFavorite = false,
  onToggleFavorite,
  onBack,
}: RouteDetailProps) {
  const fareEntry = getRouteFareEntry(route.code);
  const [copied, setCopied] = useState(false);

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
      {/* Top Navigation */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline min-h-[44px] pr-3 -ml-1"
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
              className="inline-flex items-center justify-center w-9 h-9 rounded-control bg-black/[0.04] hover:bg-black/[0.07] transition-colors text-transit-secondary hover:text-amber-500"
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
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-transit-secondary hover:text-transit-text px-2.5 py-1.5 rounded-control bg-black/[0.04] hover:bg-black/[0.07] transition-colors min-h-[36px]"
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

      {/* Route Identity Header */}
      <div className="flex items-start gap-3">
        <Badge code={route.code} color={route.color} size="lg" className="mt-0.5 shrink-0" />
        <div className="min-w-0">
          <h2 className="text-lg font-bold tracking-[-0.02em] text-transit-text leading-snug">
            {route.name}
          </h2>
          <p className="text-xs font-mono tabular-nums text-transit-secondary mt-0.5">
            {route.lengthKm.toFixed(2)} km
          </p>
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
      <div className="rounded-[14px] bg-white/80 backdrop-blur-md border border-black/[0.08] ring-1 ring-inset ring-white/70 p-3.5 space-y-3 shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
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
      </div>
    </div>
  );
}

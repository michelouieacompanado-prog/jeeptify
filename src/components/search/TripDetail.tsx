'use client';

import React, { useState } from 'react';
import { TripResult } from '@/lib/find-rides';
import { LngLat } from '@/lib/types';
import { Badge } from '@/components/ui/Badge';
import { ArrowLeft, ArrowRight, Footprints, Bus, AlertCircle, Share2, Check } from 'lucide-react';

interface TripDetailProps {
  trip: TripResult;
  originLabel: string | null;
  destinationLabel: string | null;
  onBack: () => void;
}

function formatCoord(pt: LngLat): string {
  return `${pt[1].toFixed(4)}, ${pt[0].toFixed(4)}`;
}

function formatPeso(amount: number): string {
  return `₱${amount.toFixed(2)}`;
}

function formatPassenger(type: TripResult['passengerType']): string {
  if (type === 'senior') return 'Senior citizen';
  if (type === 'pwd') return 'PWD';
  if (type === 'student') return 'Student';
  return 'Regular';
}

export function TripDetail({
  trip,
  originLabel,
  destinationLabel,
  onBack,
}: TripDetailProps) {
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    const url = window.location.href;
    const summary = trip.legs.map((l) => l.routeCode).join(' -> ');
    if (navigator.share) {
      try {
        await navigator.share({
          title: `Jeeptify Trip: ${summary}`,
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
      // Ignore
    }
  };

  return (
    <div className="px-3 py-2 space-y-4">
      {/* Back button */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline min-h-[44px] pr-2"
        >
          <ArrowLeft className="w-4 h-4" />
          All trip options
        </button>
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-medium text-transit-secondary bg-black/[0.04] px-2.5 py-0.5 rounded-full">
            {formatPassenger(trip.passengerType)}
          </span>
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1 text-xs font-medium text-transit-secondary hover:text-transit-text px-2.5 py-1.5 rounded-control bg-black/[0.04] hover:bg-black/[0.07] transition-colors min-h-[32px]"
            aria-label="Share trip link"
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

      {/* Trip summary header */}
      <div className="p-3 rounded-card border border-black/[0.08] bg-white space-y-2">
        <div className="flex items-center gap-1.5 flex-wrap">
          {trip.legs.map((leg, idx) => (
            <React.Fragment key={`${leg.routeCode}-${idx}`}>
              {idx > 0 && (
                <ArrowRight className="w-3.5 h-3.5 text-transit-secondary" />
              )}
              <Badge code={leg.routeCode} color={leg.routeColor} size="md" />
            </React.Fragment>
          ))}
        </div>

        <div className="flex items-baseline justify-between pt-1">
          <div>
            {trip.totalFare !== null ? (
              <>
                <span className="text-lg font-bold font-mono tabular-nums text-transit-text">
                  {formatPeso(trip.totalFare)}
                </span>
                <span className="text-xs text-transit-secondary ml-1.5">
                  Estimated fare
                </span>
              </>
            ) : (
              <span className="text-xs font-medium text-transit-secondary">
                Fare not available
              </span>
            )}
          </div>
          <span className="text-xs font-mono tabular-nums text-transit-secondary">
            ~{trip.totalRideKm.toFixed(1)} km ride · walk {trip.totalWalkMeters} m
          </span>
        </div>
      </div>

      {/* Step-by-step directions */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-transit-secondary">
          Step-by-step directions
        </h3>

        <ol className="space-y-2.5 text-xs">
          {trip.legs.map((leg, idx) => {
            const isFirst = idx === 0;
            const isLast = idx === trip.legs.length - 1;
            const nearBoard = isFirst && originLabel
              ? originLabel
              : formatCoord(leg.boardPoint);
            const nearAlight = isLast && destinationLabel
              ? destinationLabel
              : formatCoord(leg.alightPoint);

            return (
              <React.Fragment key={`${leg.routeCode}-${idx}`}>
                {/* Walk before leg */}
                <li className="flex items-start gap-2.5 text-transit-secondary">
                  <Footprints className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-medium text-transit-text">
                      {isFirst
                        ? `Walk ${leg.walkBeforeMeters} m to the road near ${nearBoard}`
                        : `Walk ${leg.walkBeforeMeters} m to transfer to ${leg.routeCode}`}
                    </span>
                  </div>
                </li>

                {/* Jeepney leg */}
                <li className="flex items-start gap-2.5 p-2.5 rounded-control border border-black/[0.06] bg-black/[0.02]">
                  <Bus
                    className="w-4 h-4 shrink-0 mt-0.5"
                    style={{ color: leg.routeColor }}
                  />
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-transit-text">
                        Board {leg.routeCode} ({leg.routeName})
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-transit-text">
                        {leg.fare !== null ? formatPeso(leg.fare) : 'N/A'}
                      </span>
                    </div>
                    <p className="text-transit-secondary">
                      Ride about {leg.rideKm.toFixed(1)} km ·{' '}
                      {leg.fare !== null ? 'Estimated fare' : 'Fare not available'}
                    </p>
                    <p className="text-transit-secondary">
                      Get off near {nearAlight}
                    </p>
                  </div>
                </li>
              </React.Fragment>
            );
          })}

          {/* Final walk to destination */}
          <li className="flex items-start gap-2.5 text-transit-secondary">
            <Footprints className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="font-medium text-transit-text">
              Walk {trip.walkAfterLastMeters} m to{' '}
              {destinationLabel ?? formatCoord(trip.legs[trip.legs.length - 1].alightPoint)}
            </span>
          </li>
        </ol>
      </div>

      {/* Fare disclaimer */}
      <div className="flex items-start gap-2 p-2.5 rounded-control bg-black/[0.03] border border-black/[0.06] text-[11px] text-transit-secondary leading-relaxed">
        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <span>
          Estimate only. The driver&apos;s collected fare and a valid ID decide
          the final amount. Rates are unverified placeholders.
        </span>
      </div>
    </div>
  );
}

'use client';

import React, { useState, useEffect, useRef } from 'react';
import { TripResult } from '@/lib/find-rides';
import { estimateTripEta } from '@/lib/eta';
import { downloadTripCardPng } from '@/lib/trip-card-png';
import { haversineDistanceMeters } from '@/lib/geo';
import { getStrings, Language } from '@/lib/i18n';
import { LngLat } from '@/lib/types';
import { Badge } from '@/components/ui/Badge';
import { SukliHelper } from '@/components/routes/SukliHelper';
import {
  ArrowLeft,
  ArrowRight,
  ArrowLeftRight,
  Footprints,
  Bus,
  AlertCircle,
  Share2,
  Check,
  Navigation,
  Bell,
  Square,
  Volume2,
  VolumeX,
  QrCode,
  ClipboardList,
  Download,
} from 'lucide-react';

interface TripDetailProps {
  trip: TripResult;
  originLabel: string | null;
  destinationLabel: string | null;
  lang?: Language;
  onOpenQr?: (title: string) => void;
  onReturnTrip?: () => void;
  onBack: () => void;
}

const DROP_OFF_ALERT_METERS = 250;

function formatCoord(pt: LngLat): string {
  return `${pt[1].toFixed(4)}, ${pt[0].toFixed(4)}`;
}

function formatPeso(amount: number): string {
  return `₱${amount.toFixed(2)}`;
}

export function TripDetail({
  trip,
  originLabel,
  destinationLabel,
  lang = 'en',
  onOpenQr,
  onReturnTrip,
  onBack,
}: TripDetailProps) {
  const s = getStrings(lang);
  const eta = estimateTripEta(
    trip.totalRideKm,
    trip.totalWalkMeters,
    trip.legs.length
  );
  const [copied, setCopied] = useState(false);
  const [copiedText, setCopiedText] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const handleCopyItinerary = async () => {
    const header = `${originLabel ?? 'Origin'} -> ${
      destinationLabel ?? 'Destination'
    } (${trip.legs.map((l) => l.routeCode).join(' -> ')})`;
    const steps: string[] = [];
    trip.legs.forEach((leg, idx) => {
      const fareText = leg.fare !== null ? `₱${leg.fare}` : 'N/A';
      steps.push(
        idx === 0
          ? `1. Walk ${leg.walkBeforeMeters} m, board ${leg.routeCode} (${leg.routeName}) — ~${leg.rideKm.toFixed(1)} km (${fareText})`
          : `${idx + 1}. Walk ${leg.walkBeforeMeters} m to transfer to ${leg.routeCode} (${leg.routeName}) — ~${leg.rideKm.toFixed(1)} km (${fareText})`
      );
    });
    steps.push(`Walk ${trip.walkAfterLastMeters} m to destination.`);
    const totalLine = `Estimated fare (${passengerLabel}): ${
      trip.totalFare !== null ? `₱${trip.totalFare.toFixed(2)}` : 'N/A'
    } | ${eta.label}`;
    const text = [header, '', ...steps, '', totalLine, 'via Jeeptify Iligan'].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedText(true);
      setTimeout(() => setCopiedText(false), 2000);
    } catch {
      // Ignore
    }
  };

  // Stop speech synthesis on unmount
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleToggleSpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    const spokenSteps: string[] = [];
    trip.legs.forEach((leg, idx) => {
      const isFirst = idx === 0;
      const isLast = idx === trip.legs.length - 1;
      const nearBoard =
        isFirst && originLabel ? originLabel : 'the boarding point';
      const nearAlight =
        isLast && destinationLabel ? destinationLabel : 'the drop-off point';

      spokenSteps.push(
        isFirst
          ? s.walkToRoad(leg.walkBeforeMeters, nearBoard)
          : s.walkTransfer(leg.walkBeforeMeters, leg.routeCode)
      );
      spokenSteps.push(
        `${s.boardJeep(leg.routeCode, leg.routeName)}. ${s.rideAbout(
          leg.rideKm.toFixed(1)
        )}. ${s.getOffNear(nearAlight)}.`
      );
    });
    spokenSteps.push(
      s.walkToDest(
        trip.walkAfterLastMeters,
        destinationLabel ?? 'your destination'
      )
    );

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(spokenSteps.join(' '));
    utterance.lang = lang === 'ceb' ? 'fil-PH' : 'en-US';
    utterance.rate = 0.96;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  // Live Ride Mode state
  const [rideActive, setRideActive] = useState(false);
  const [activeLegIdx, setActiveLegIdx] = useState(0);
  const [distToDropOffM, setDistToDropOffM] = useState<number | null>(null);
  const [rideError, setRideError] = useState<string | null>(null);
  const alertedLegsRef = useRef<Set<number>>(new Set());
  const watchIdRef = useRef<number | null>(null);

  const passengerLabel =
    trip.passengerType === 'senior'
      ? s.senior
      : trip.passengerType === 'pwd'
      ? s.pwd
      : trip.passengerType === 'student'
      ? s.student
      : s.regular;

  // Clean up GPS watcher when stopped or unmounted
  useEffect(() => {
    if (!rideActive) {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      return;
    }

    if (!navigator.geolocation) {
      setRideError('Geolocation is not supported on this device.');
      setRideActive(false);
      return;
    }

    const leg = trip.legs[activeLegIdx];
    if (!leg) return;

    setRideError(null);
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const userPt: LngLat = [pos.coords.longitude, pos.coords.latitude];
        const distM = Math.round(haversineDistanceMeters(userPt, leg.alightPoint));
        setDistToDropOffM(distM);

        if (
          distM <= DROP_OFF_ALERT_METERS &&
          !alertedLegsRef.current.has(activeLegIdx)
        ) {
          alertedLegsRef.current.add(activeLegIdx);
          if (typeof navigator.vibrate === 'function') {
            navigator.vibrate([200, 100, 200]);
          }
        }
      },
      (err) => {
        setRideError(
          window.location.protocol !== 'https:' &&
            window.location.hostname !== 'localhost'
            ? 'Live Ride Mode requires HTTPS.'
            : `GPS unavailable (${err.message}).`
        );
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 3000 }
    );

    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, [rideActive, activeLegIdx, trip.legs]);

  const handleToggleRideMode = () => {
    if (rideActive) {
      setRideActive(false);
      setDistToDropOffM(null);
      setRideError(null);
    } else {
      alertedLegsRef.current.clear();
      setActiveLegIdx(0);
      setDistToDropOffM(null);
      setRideActive(true);
    }
  };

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

  const isApproaching =
    rideActive &&
    distToDropOffM !== null &&
    distToDropOffM <= DROP_OFF_ALERT_METERS;

  return (
    <div className="px-1 py-2 space-y-4">
      {/* Sticky Back button + Voice + QR + Share */}
      <div className="sticky top-0 z-10 -mx-1 px-1 py-0.5 flex items-center justify-between gap-2 backdrop-blur-md rounded-control">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-accent hover:underline min-h-[40px] pr-2"
        >
          <ArrowLeft className="w-4 h-4" />
          {s.allTripOptions}
        </button>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleToggleSpeech}
            className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-1.5 rounded-control transition-colors min-h-[32px] ${
              isSpeaking
                ? 'bg-accent text-white'
                : 'text-transit-secondary hover:text-transit-text bg-black/[0.05] hover:bg-black/[0.08]'
            }`}
            aria-label={isSpeaking ? 'Stop voice readout' : 'Read steps aloud'}
            title={isSpeaking ? 'Stop reading' : 'Listen to directions'}
          >
            {isSpeaking ? (
              <VolumeX className="w-3.5 h-3.5" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
          </button>
          {onOpenQr && (
            <button
              type="button"
              onClick={() =>
                onOpenQr(
                  `Trip: ${trip.legs.map((l) => l.routeCode).join(' → ')}`
                )
              }
              className="inline-flex items-center justify-center w-8 h-8 rounded-control bg-black/[0.05] hover:bg-black/[0.08] text-transit-secondary hover:text-transit-text transition-colors"
              aria-label="Show QR code for trip"
              title="QR code"
            >
              <QrCode className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={handleShare}
            className="inline-flex items-center gap-1 text-xs font-medium text-transit-secondary hover:text-transit-text px-2 py-1.5 rounded-control bg-black/[0.05] hover:bg-black/[0.08] transition-colors min-h-[32px]"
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
      <div className="p-3 rounded-[14px] border border-black/[0.08] bg-white/85 space-y-2 shadow-subtle">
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
                  {s.estimatedFare}
                </span>
              </>
            ) : (
              <span className="text-xs font-medium text-transit-secondary">
                {s.fareNotAvailable}
              </span>
            )}
          </div>
          <span className="text-xs font-mono tabular-nums text-transit-secondary">
            <strong className="font-sans text-transit-text">{eta.label}</strong> · ~
            {trip.totalRideKm.toFixed(1)} km
          </span>
        </div>

        {trip.totalFare !== null && <SukliHelper farePerRider={trip.totalFare} />}
      </div>

      {/* Live Ride Mode + Return Trip Actions */}
      <div className="space-y-2">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleToggleRideMode}
            className={`flex-1 min-h-[42px] rounded-[10px] text-xs font-semibold flex items-center justify-center gap-2 transition ${
              rideActive
                ? 'bg-rose-600 text-white hover:bg-rose-700'
                : 'bg-accent text-white hover:bg-accent-hover shadow-subtle'
            }`}
          >
            {rideActive ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current" />
                {s.stopRideMode}
              </>
            ) : (
              <>
                <Navigation className="w-3.5 h-3.5" />
                {s.startRideMode}
              </>
            )}
          </button>

          {onReturnTrip && (
            <button
              type="button"
              onClick={onReturnTrip}
              title="Swap origin & destination to find your return trip"
              className="px-3 min-h-[42px] rounded-[10px] text-xs font-semibold border border-black/[0.1] bg-white/80 hover:bg-white text-transit-text flex items-center gap-1.5 shrink-0 transition"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-accent" />
              Return
            </button>
          )}
        </div>

        {rideActive && (
          <div
            className={`p-3 rounded-[12px] border text-xs space-y-1.5 ${
              isApproaching
                ? 'bg-amber-50 border-amber-300 text-amber-900'
                : 'bg-accent/[0.06] border-accent/20 text-transit-text'
            }`}
          >
            <div className="flex items-center justify-between gap-2 font-semibold">
              <span className="flex items-center gap-1.5">
                {isApproaching ? (
                  <Bell className="w-4 h-4 text-amber-600 animate-bounce" />
                ) : (
                  <Navigation className="w-3.5 h-3.5 text-accent" />
                )}
                Leg {activeLegIdx + 1} of {trip.legs.length}:{' '}
                {trip.legs[activeLegIdx].routeCode}
              </span>
              {distToDropOffM !== null && (
                <span className="font-mono tabular-nums">
                  {isApproaching
                    ? s.approachingStop(distToDropOffM)
                    : s.distanceToDropOff(distToDropOffM)}
                </span>
              )}
            </div>
            {isApproaching && (
              <p className="text-[11px] font-medium text-amber-800">
                {s.nearDropOffAlert}
              </p>
            )}
            {trip.legs.length > 1 && activeLegIdx < trip.legs.length - 1 && (
              <button
                type="button"
                onClick={() => {
                  setActiveLegIdx((i) => i + 1);
                  setDistToDropOffM(null);
                }}
                className="text-accent font-semibold hover:underline"
              >
                Switch to leg {activeLegIdx + 2} ({trip.legs[activeLegIdx + 1].routeCode}) →
              </button>
            )}
          </div>
        )}

        {rideError && (
          <p className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-control px-2.5 py-1.5">
            {rideError}
          </p>
        )}
      </div>

      {/* Step-by-step directions + Copy Itinerary + Save PNG */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-transit-secondary">
            {s.stepByStep}
          </h3>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() =>
                downloadTripCardPng(trip, originLabel, destinationLabel)
              }
              className="inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:underline"
              title="Download trip card as PNG image"
            >
              <Download className="w-3 h-3" />
              <span>Save PNG</span>
            </button>
            <button
              type="button"
              onClick={handleCopyItinerary}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:underline"
            >
              {copiedText ? (
                <>
                  <Check className="w-3 h-3 text-emerald-600" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <ClipboardList className="w-3 h-3" />
                  <span>Copy text</span>
                </>
              )}
            </button>
          </div>
        </div>

        <ol className="space-y-2.5 text-xs">
          {trip.legs.map((leg, idx) => {
            const isFirst = idx === 0;
            const isLast = idx === trip.legs.length - 1;
            const nearBoard =
              isFirst && originLabel ? originLabel : formatCoord(leg.boardPoint);
            const nearAlight =
              isLast && destinationLabel
                ? destinationLabel
                : formatCoord(leg.alightPoint);

            return (
              <React.Fragment key={`${leg.routeCode}-${idx}`}>
                <li className="flex items-start gap-2.5 text-transit-secondary">
                  <Footprints className="w-4 h-4 shrink-0 mt-0.5" />
                  <span className="font-medium text-transit-text">
                    {isFirst
                      ? s.walkToRoad(leg.walkBeforeMeters, nearBoard)
                      : s.walkTransfer(leg.walkBeforeMeters, leg.routeCode)}
                  </span>
                </li>

                <li className="flex items-start gap-2.5 p-2.5 rounded-control border border-black/[0.06] bg-white/65">
                  <Bus
                    className="w-4 h-4 shrink-0 mt-0.5"
                    style={{ color: leg.routeColor }}
                  />
                  <div className="flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-transit-text">
                        {s.boardJeep(leg.routeCode, leg.routeName)}
                      </span>
                      <span className="font-mono tabular-nums font-semibold text-transit-text">
                        {leg.fare !== null ? formatPeso(leg.fare) : 'N/A'}
                      </span>
                    </div>
                    <p className="text-transit-secondary">
                      {s.rideAbout(leg.rideKm.toFixed(1))} ·{' '}
                      {leg.fare !== null ? s.estimatedFare : s.fareNotAvailable}
                    </p>
                    <p className="text-transit-secondary">
                      {s.getOffNear(nearAlight)}
                    </p>
                  </div>
                </li>
              </React.Fragment>
            );
          })}

          <li className="flex items-start gap-2.5 text-transit-secondary">
            <Footprints className="w-4 h-4 shrink-0 mt-0.5" />
            <span className="font-medium text-transit-text">
              {s.walkToDest(
                trip.walkAfterLastMeters,
                destinationLabel ??
                  formatCoord(trip.legs[trip.legs.length - 1].alightPoint)
              )}
            </span>
          </li>
        </ol>
      </div>

      {/* Fare disclaimer */}
      <div className="flex items-start gap-2 p-2.5 rounded-control bg-black/[0.03] border border-black/[0.06] text-[11px] text-transit-secondary leading-relaxed">
        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <span>{s.fareDisclaimer}</span>
      </div>
    </div>
  );
}

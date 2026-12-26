'use client';

import React, { useState, useEffect, useRef } from 'react';
import { TripResult } from '@/lib/find-rides';
import { estimateTripEta } from '@/lib/eta';
import { downloadTripCardPng } from '@/lib/trip-card-png';
import {
  buildSpokenDirections,
  formatVoiceLabel,
  pickBestVoice,
  rankVoices,
  speakableRouteCode,
  speakSegments,
  SpeechController,
  SpokenSegment,
} from '@/lib/voice';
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
const VOICE_STORAGE_KEY = 'jeeptify:voice:v1';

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
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [preferredVoiceName, setPreferredVoiceName] = useState<string | null>(null);
  const [speechRate, setSpeechRate] = useState<number>(0.98);
  const [spokenSegments, setSpokenSegments] = useState<SpokenSegment[]>([]);
  const [activeSegmentIdx, setActiveSegmentIdx] = useState<number | null>(null);
  const speechCtrlRef = useRef<SpeechController | null>(null);

  // Load device TTS voices (handles async voiceschanged on Chrome/Android/Edge)
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      const saved = window.localStorage.getItem(VOICE_STORAGE_KEY);
      if (saved) setPreferredVoiceName(saved);
    } catch {
      // Ignore storage errors
    }

    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices();
      if (list.length > 0) setAvailableVoices(list);
    };
    loadVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices);
    };
  }, []);

  const rankedVoices = rankVoices(availableVoices, lang);
  const activeVoice = pickBestVoice(availableVoices, lang, preferredVoiceName);
  const activeVoiceRef = useRef<SpeechSynthesisVoice | null>(activeVoice);
  activeVoiceRef.current = activeVoice;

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
      speechCtrlRef.current?.stop();
      speechCtrlRef.current = null;
    };
  }, []);

  const startSpeaking = (
    voiceOverride?: SpeechSynthesisVoice | null,
    rateOverride?: number,
    fromIdx = 0
  ) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    speechCtrlRef.current?.stop();

    const segments = buildSpokenDirections(
      trip,
      originLabel,
      destinationLabel,
      lang,
      eta.label
    );
    const slice = segments.slice(fromIdx);
    const voiceToUse =
      voiceOverride !== undefined ? voiceOverride : activeVoice;
    const rateToUse = rateOverride ?? speechRate;

    setSpokenSegments(segments);
    setIsSpeaking(true);
    setActiveSegmentIdx(fromIdx);

    speechCtrlRef.current = speakSegments(slice, {
      lang,
      voice: voiceToUse,
      rate: rateToUse,
      onSegmentChange: (offset) => setActiveSegmentIdx(fromIdx + offset),
      onDone: () => {
        setIsSpeaking(false);
        setActiveSegmentIdx(null);
      },
      onError: () => {
        setIsSpeaking(false);
        setActiveSegmentIdx(null);
      },
    });
  };

  const handleToggleSpeech = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (isSpeaking) {
      speechCtrlRef.current?.stop();
      speechCtrlRef.current = null;
      setIsSpeaking(false);
      setActiveSegmentIdx(null);
      return;
    }
    startSpeaking();
  };

  const handleChangeVoice = (voiceName: string) => {
    const nextName = voiceName || null;
    setPreferredVoiceName(nextName);
    try {
      if (nextName) window.localStorage.setItem(VOICE_STORAGE_KEY, nextName);
      else window.localStorage.removeItem(VOICE_STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
    if (isSpeaking) {
      const nextVoice = pickBestVoice(availableVoices, lang, nextName);
      startSpeaking(nextVoice, speechRate, activeSegmentIdx ?? 0);
    }
  };

  const handleChangeRate = (nextRate: number) => {
    setSpeechRate(nextRate);
    if (isSpeaking) {
      startSpeaking(activeVoice, nextRate, activeSegmentIdx ?? 0);
    }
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
          // Gentle natural voice heads-up when approaching drop-off
          if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
            const codeSpoken = speakableRouteCode(leg.routeCode);
            const alertText =
              lang === 'ceb'
                ? `Hapit na ka manaog sa jeep nga ${codeSpoken}. Andama ang pag-ingon ug lugar lang.`
                : `Heads up! You are approaching your drop-off for jeepney ${codeSpoken}. Get ready to say lugar lang.`;
            speakSegments(
              [{ legIndex: activeLegIdx, kind: 'ride', text: alertText }],
              { lang, voice: activeVoiceRef.current, rate: 0.98 }
            );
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
  }, [rideActive, activeLegIdx, trip.legs, lang]);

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
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleSpeech}
            className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-1.5 rounded-control border transition-colors min-h-[32px] ${
              isSpeaking
                ? 'bg-accent text-white border-accent'
                : 'glass-card text-transit-text hover:text-accent'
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
              className="glass-card inline-flex items-center justify-center w-8 h-8 rounded-control border text-transit-text hover:text-accent transition-colors"
              aria-label="Show QR code for trip"
              title="QR code"
            >
              <QrCode className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            onClick={handleShare}
            className="glass-card inline-flex items-center gap-1 text-xs font-semibold text-transit-text hover:text-accent px-2.5 py-1.5 rounded-control border transition-colors min-h-[32px]"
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
      <div className="glass-card p-3.5 rounded-[15px] border space-y-2">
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
              className="glass-card px-3 min-h-[42px] rounded-[10px] text-xs font-semibold border text-transit-text hover:border-black/[0.18] flex items-center gap-1.5 shrink-0 transition"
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

      {/* Active Voice Readout Mini-Player (appears only while speaking) */}
      {isSpeaking && (
        <div className="popover-enter glass-card rounded-[13px] border border-accent/30 p-3 space-y-2.5 text-xs">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0">
              <span
                aria-hidden
                className="w-2 h-2 rounded-full bg-accent animate-pulse mt-1.5 shrink-0"
              />
              <div className="min-w-0">
                <span className="text-[11px] font-semibold text-accent block">
                  Speaking directions
                  {activeVoice ? ` · ${formatVoiceLabel(activeVoice)}` : ''}
                </span>
                {activeSegmentIdx !== null && spokenSegments[activeSegmentIdx] && (
                  <p className="text-transit-text text-[12px] leading-snug mt-0.5">
                    {spokenSegments[activeSegmentIdx].text}
                  </p>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={handleToggleSpeech}
              className="text-[11px] font-semibold text-rose-600 hover:underline shrink-0"
            >
              Stop
            </button>
          </div>

          <div className="flex items-center gap-2 pt-1 border-t border-black/[0.06]">
            {rankedVoices.length > 1 && (
              <select
                aria-label="Choose voice"
                value={activeVoice?.name ?? ''}
                onChange={(e) => handleChangeVoice(e.target.value)}
                className="flex-1 min-w-0 h-7 px-2 rounded-[7px] border border-black/[0.1] bg-white text-[11px] text-transit-text"
              >
                {rankedVoices.slice(0, 8).map((v) => (
                  <option key={v.name} value={v.name}>
                    {formatVoiceLabel(v)}
                  </option>
                ))}
              </select>
            )}
            <div className="inline-flex items-center rounded-[7px] bg-black/[0.05] p-0.5 shrink-0">
              {([
                { rate: 0.9, label: '0.9×' },
                { rate: 0.98, label: '1×' },
                { rate: 1.1, label: '1.1×' },
              ] as const).map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => handleChangeRate(opt.rate)}
                  className={`px-2 py-0.5 rounded-[5px] text-[10px] font-semibold transition ${
                    speechRate === opt.rate
                      ? 'segment-active bg-white text-transit-text shadow-subtle'
                      : 'text-transit-secondary hover:text-transit-text'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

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

                <li
                  className={`glass-card flex items-start gap-2.5 p-3 rounded-[12px] border transition-all ${
                    isSpeaking &&
                    activeSegmentIdx !== null &&
                    spokenSegments[activeSegmentIdx]?.legIndex === idx &&
                    spokenSegments[activeSegmentIdx]?.kind === 'ride'
                      ? 'border-accent ring-2 ring-accent/25'
                      : ''
                  }`}
                >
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
      <div className="glass-card flex items-start gap-2 p-2.5 rounded-[11px] border text-[11px] text-transit-secondary leading-relaxed">
        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
        <span>{s.fareDisclaimer}</span>
      </div>
    </div>
  );
}

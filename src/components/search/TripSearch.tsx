'use client';

import React, { useState, useRef, useCallback, useEffect } from 'react';
import { LngLat } from '@/lib/types';
import { APP_CONFIG } from '@/lib/config';
import { PassengerType, TripSortMode } from '@/lib/find-rides';
import { LocalLandmark, searchLocalLandmarks } from '@/lib/landmarks';
import { RecentTrip, SavedPlace, SavedPlaceSlot } from '@/lib/storage';
import {
  ArrowUpDown,
  LocateFixed,
  MapPin,
  AlertCircle,
  Home,
  GraduationCap,
  Briefcase,
  Clock,
  X,
  BarChart3,
  SlidersHorizontal,
} from 'lucide-react';

export interface PhotonFeature {
  type: 'Feature';
  geometry: { type: 'Point'; coordinates: [number, number] };
  properties: {
    name?: string;
    street?: string;
    city?: string;
    country?: string;
  };
}

interface TripSearchProps {
  originPin: LngLat | null;
  destinationPin: LngLat | null;
  originLabel: string | null;
  destinationLabel: string | null;
  passengerType: PassengerType;
  onChangePassengerType: (type: PassengerType) => void;
  maxWalkMeters?: number;
  onChangeMaxWalkMeters?: (m: number) => void;
  sortBy?: TripSortMode;
  onChangeSortBy?: (mode: TripSortMode) => void;
  onSetOrigin: (coord: LngLat, label: string | null) => void;
  onSetDestination: (coord: LngLat, label: string | null) => void;
  onSwap: () => void;
  onSearch: (origin: LngLat, destination: LngLat) => void;
  onRequestOriginPin: () => void;
  onRequestDestinationPin: () => void;
  onClear: () => void;
  awaitingPin: 'origin' | 'destination' | null;
  savedPlaces?: SavedPlace[];
  recentTrips?: RecentTrip[];
  onSavePlace?: (slot: SavedPlaceSlot, coord: LngLat, label: string) => void;
  onRemoveSavedPlace?: (slot: SavedPlaceSlot) => void;
  onSelectRecentTrip?: (trip: RecentTrip) => void;
  onClearRecentTrips?: () => void;
  onOpenCommuteStats?: () => void;
}

function formatPin(pin: LngLat | null): string {
  if (!pin) return '';
  return `${pin[1].toFixed(5)}, ${pin[0].toFixed(5)}`;
}

function labelFromFeature(f: PhotonFeature): string {
  const p = f.properties;
  const parts = [p.name, p.street, p.city].filter(Boolean);
  return (
    parts.join(', ') ||
    `${f.geometry.coordinates[1].toFixed(5)}, ${f.geometry.coordinates[0].toFixed(5)}`
  );
}

const PASSENGER_OPTIONS: Array<{ value: PassengerType; label: string }> = [
  { value: 'regular', label: 'Regular' },
  { value: 'student', label: 'Student' },
  { value: 'senior', label: 'Senior' },
  { value: 'pwd', label: 'PWD' },
];

type FieldFocus = 'origin' | 'destination' | null;

export function TripSearch({
  originPin,
  destinationPin,
  originLabel,
  destinationLabel,
  passengerType,
  onChangePassengerType,
  maxWalkMeters = 300,
  onChangeMaxWalkMeters,
  sortBy = 'transfers',
  onChangeSortBy,
  onSetOrigin,
  onSetDestination,
  onSwap,
  onSearch,
  onRequestOriginPin,
  onRequestDestinationPin,
  onClear,
  awaitingPin,
  savedPlaces = [],
  recentTrips = [],
  onSavePlace,
  onRemoveSavedPlace,
  onSelectRecentTrip,
  onClearRecentTrips,
  onOpenCommuteStats,
}: TripSearchProps) {
  const [focus, setFocus] = useState<FieldFocus>(null);
  const [originText, setOriginText] = useState('');
  const [destText, setDestText] = useState('');
  const [suggestions, setSuggestions] = useState<PhotonFeature[]>([]);
  const [localMatches, setLocalMatches] = useState<LocalLandmark[]>([]);
  const [loading, setLoading] = useState(false);
  const [geocodeMessage, setGeocodeMessage] = useState<string | null>(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (focus !== 'origin') {
      setOriginText(originLabel || formatPin(originPin));
    }
  }, [originPin, originLabel, focus]);

  useEffect(() => {
    if (focus !== 'destination') {
      setDestText(destinationLabel || formatPin(destinationPin));
    }
  }, [destinationPin, destinationLabel, focus]);

  const geocodeQuery = useCallback(async (query: string, field: FieldFocus) => {
    if (!query || query.trim().length < 3) {
      setSuggestions([]);
      setGeocodeMessage(null);
      return;
    }
    setLoading(true);
    setGeocodeMessage(null);
    try {
      const [minLng, minLat, maxLng, maxLat] = APP_CONFIG.iliganBBox;
      const url = new URL(APP_CONFIG.geocoder.url);
      url.searchParams.set('q', query.trim());
      url.searchParams.set('limit', '5');
      url.searchParams.set('lat', String(APP_CONFIG.defaultCenter[1]));
      url.searchParams.set('lon', String(APP_CONFIG.defaultCenter[0]));
      url.searchParams.set('bbox', `${minLng},${minLat},${maxLng},${maxLat}`);

      const res = await fetch(url.toString());
      if (!res.ok) throw new Error('Search service unavailable');
      const data = await res.json();
      const features: PhotonFeature[] = data.features ?? [];
      if (field) {
        setSuggestions(features);
        if (features.length === 0) {
          setGeocodeMessage('No place found in Iligan. Tap the map pin to set it.');
        }
      }
    } catch {
      setSuggestions([]);
      setGeocodeMessage('Search service is unavailable. Tap the map pin to set your point.');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleInputChange = useCallback(
    (value: string, field: 'origin' | 'destination') => {
      if (field === 'origin') setOriginText(value);
      else setDestText(value);
      setSuggestions([]);
      setLocalMatches(searchLocalLandmarks(value));
      setGeocodeMessage(null);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        geocodeQuery(value, field);
      }, APP_CONFIG.geocoder.debounceMs);
    },
    [geocodeQuery]
  );

  const handleLocalSelect = useCallback(
    (landmark: LocalLandmark) => {
      if (focus === 'origin') {
        setOriginText(landmark.name);
        onSetOrigin(landmark.coordinates, landmark.name);
      } else if (focus === 'destination') {
        setDestText(landmark.name);
        onSetDestination(landmark.coordinates, landmark.name);
      }
      setSuggestions([]);
      setLocalMatches([]);
      setGeocodeMessage(null);
      setFocus(null);
    },
    [focus, onSetOrigin, onSetDestination]
  );

  const handleSuggestionSelect = useCallback(
    (feature: PhotonFeature) => {
      const coords: LngLat = [
        feature.geometry.coordinates[0],
        feature.geometry.coordinates[1],
      ];
      const label = labelFromFeature(feature);
      if (focus === 'origin') {
        setOriginText(label);
        onSetOrigin(coords, label);
      } else if (focus === 'destination') {
        setDestText(label);
        onSetDestination(coords, label);
      }
      setSuggestions([]);
      setLocalMatches([]);
      setGeocodeMessage(null);
      setFocus(null);
    },
    [focus, onSetOrigin, onSetDestination]
  );

  const handleUseMyLocation = useCallback(() => {
    if (!navigator.geolocation) {
      setGeoError('Geolocation is not supported by your browser.');
      return;
    }
    setIsLocating(true);
    setGeoError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const coords: LngLat = [pos.coords.longitude, pos.coords.latitude];
        onSetOrigin(coords, 'My location');
      },
      (err) => {
        setIsLocating(false);
        if (
          window.location.protocol !== 'https:' &&
          window.location.hostname !== 'localhost'
        ) {
          setGeoError('Location requires HTTPS. Tap the map pin to set origin.');
        } else {
          setGeoError(`Location denied or unavailable (${err.message}). Tap the map pin instead.`);
        }
      },
      { timeout: 8000, enableHighAccuracy: true }
    );
  }, [onSetOrigin]);

  const canSearch = Boolean(originPin && destinationPin);

  return (
    <div className="px-1 pt-1 pb-2 space-y-3">
      {/* Unified Apple Maps Directions Card */}
      <div className="glass-card rounded-[14px] border overflow-visible">
        {/* Origin row */}
        <div
          className={`flex items-center gap-2 px-3 py-1.5 transition-colors rounded-t-card ${
            awaitingPin === 'origin' ? 'bg-accent/[0.06]' : ''
          }`}
        >
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 shrink-0 ring-4 ring-emerald-500/15" />
          <div className="relative flex-1 min-w-0">
            <input
              type="text"
              data-search-input="true"
              aria-label="Origin"
              className="w-full min-h-[40px] text-sm bg-transparent text-transit-text placeholder:text-transit-tertiary outline-none"
              placeholder="From — search or tap map"
              value={originText}
              onFocus={() => setFocus('origin')}
              onBlur={() => setTimeout(() => setFocus(null), 180)}
              onChange={(e) => handleInputChange(e.target.value, 'origin')}
            />
            {focus === 'origin' && (localMatches.length > 0 || suggestions.length > 0 || loading) && (
              <SuggestionDropdown
                localMatches={localMatches}
                suggestions={suggestions}
                loading={loading}
                onSelectLocal={handleLocalSelect}
                onSelect={handleSuggestionSelect}
              />
            )}
          </div>
          <button
            type="button"
            onClick={handleUseMyLocation}
            disabled={isLocating}
            title="Use my location"
            aria-label="Use my location for origin"
            className="w-9 h-9 rounded-control text-transit-secondary hover:bg-black/[0.05] flex items-center justify-center shrink-0 transition"
          >
            <LocateFixed
              className={`w-4 h-4 ${isLocating ? 'animate-pulse text-accent' : ''}`}
            />
          </button>
          <button
            type="button"
            onClick={onRequestOriginPin}
            title="Tap map to set origin"
            aria-label="Tap map to set origin"
            className={`w-9 h-9 rounded-control flex items-center justify-center shrink-0 transition ${
              awaitingPin === 'origin'
                ? 'bg-accent text-white'
                : 'text-transit-secondary hover:bg-black/[0.05]'
            }`}
          >
            <MapPin className="w-4 h-4" />
          </button>
        </div>

        {/* Hairline inset divider */}
        <div className="h-px bg-black/[0.06] ml-8" />

        {/* Destination row */}
        <div
          className={`flex items-center gap-2 px-3 py-1.5 transition-colors rounded-b-card ${
            awaitingPin === 'destination' ? 'bg-accent/[0.06]' : ''
          }`}
        >
          <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0 ring-4 ring-rose-500/15" />
          <div className="relative flex-1 min-w-0">
            <input
              type="text"
              aria-label="Destination"
              className="w-full min-h-[40px] text-sm bg-transparent text-transit-text placeholder:text-transit-tertiary outline-none"
              placeholder="To — search or tap map"
              value={destText}
              onFocus={() => setFocus('destination')}
              onBlur={() => setTimeout(() => setFocus(null), 180)}
              onChange={(e) => handleInputChange(e.target.value, 'destination')}
            />
            {focus === 'destination' && (localMatches.length > 0 || suggestions.length > 0 || loading) && (
              <SuggestionDropdown
                localMatches={localMatches}
                suggestions={suggestions}
                loading={loading}
                onSelectLocal={handleLocalSelect}
                onSelect={handleSuggestionSelect}
              />
            )}
          </div>
          <button
            type="button"
            onClick={onSwap}
            title="Swap origin and destination"
            aria-label="Swap origin and destination"
            className="w-9 h-9 rounded-control text-transit-secondary hover:bg-black/[0.05] flex items-center justify-center shrink-0 transition"
          >
            <ArrowUpDown className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onRequestDestinationPin}
            title="Tap map to set destination"
            aria-label="Tap map to set destination"
            className={`w-9 h-9 rounded-control flex items-center justify-center shrink-0 transition ${
              awaitingPin === 'destination'
                ? 'bg-accent text-white'
                : 'text-transit-secondary hover:bg-black/[0.05]'
            }`}
          >
            <MapPin className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Passenger Type Segmented Control */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-medium text-transit-secondary px-0.5 block">
          Passenger type · discounted fares for Student, Senior &amp; PWD
        </span>
        <div
          className="grid grid-cols-4 p-1 rounded-[11px] bg-black/[0.08] border border-black/[0.06]"
          role="radiogroup"
          aria-label="Passenger type"
        >
          {PASSENGER_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              type="button"
              role="radio"
              aria-checked={passengerType === opt.value}
              onClick={() => onChangePassengerType(opt.value)}
              className={`py-1.5 px-1 rounded-[8px] text-xs font-semibold transition-all duration-150 ${
                passengerType === opt.value
                  ? 'segment-active bg-white text-transit-text shadow-[0_2px_6px_rgba(0,0,0,0.12)]'
                  : 'text-transit-secondary hover:text-transit-text'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Compact Walk Comfort & Sort Preferences */}
      {(onChangeMaxWalkMeters || onChangeSortBy) && (
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={() => setShowOptions((v) => !v)}
            aria-expanded={showOptions}
            className="inline-flex items-center gap-1.5 text-[11px] font-medium text-transit-secondary hover:text-transit-text px-0.5"
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>
              Walk &amp; sort: {maxWalkMeters} m ·{' '}
              {sortBy === 'fare'
                ? 'Lowest fare'
                : sortBy === 'walk'
                ? 'Least walking'
                : 'Fewest transfers'}
            </span>
          </button>

          {showOptions && (
            <div className="glass-card p-3 rounded-[13px] border space-y-2.5 text-xs">
              {onChangeMaxWalkMeters && (
                <div className="space-y-1">
                  <span className="text-[11px] text-transit-secondary block">
                    Max walk comfort
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {[150, 300, 500].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => onChangeMaxWalkMeters(m)}
                        className={`py-1.5 rounded-[8px] text-[11px] font-semibold transition ${
                          maxWalkMeters === m
                            ? 'bg-accent text-white'
                            : 'bg-white text-transit-text border border-black/[0.08]'
                        }`}
                      >
                        {m} m
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {onChangeSortBy && (
                <div className="space-y-1">
                  <span className="text-[11px] text-transit-secondary block">
                    Priority
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {([
                      { id: 'transfers', label: 'Transfers' },
                      { id: 'fare', label: 'Cheapest' },
                      { id: 'walk', label: 'Less walk' },
                    ] as const).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeSortBy(opt.id)}
                        className={`py-1.5 rounded-[8px] text-[11px] font-semibold transition ${
                          sortBy === opt.id
                            ? 'bg-accent text-white'
                            : 'bg-white text-transit-text border border-black/[0.08]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Geocoder / Location feedback */}
      {geocodeMessage && (
        <div className="flex items-start gap-1.5 text-xs text-amber-800 bg-amber-50/90 border border-amber-200/80 rounded-control px-2.5 py-2">
          <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
          <span>{geocodeMessage}</span>
        </div>
      )}

      {geoError && (
        <div className="flex items-start gap-1.5 text-xs text-rose-800 bg-rose-50/90 border border-rose-200/80 rounded-control px-2.5 py-2">
          <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
          <span>{geoError}</span>
        </div>
      )}

      {awaitingPin && (
        <p className="text-xs text-accent text-center font-medium">
          Tap anywhere on the map to set your{' '}
          {awaitingPin === 'origin' ? 'origin (A)' : 'destination (B)'}.
        </p>
      )}

      {/* Action Row */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => originPin && destinationPin && onSearch(originPin, destinationPin)}
          disabled={!canSearch}
          className={`flex-1 min-h-[44px] rounded-[10px] text-sm font-semibold transition-all duration-150 ${
            canSearch
              ? 'bg-accent text-white hover:bg-accent-hover active:scale-[0.985] shadow-subtle'
              : 'bg-black/[0.06] text-transit-tertiary cursor-not-allowed'
          }`}
        >
          Find jeepney
        </button>
        <button
          type="button"
          onClick={onClear}
          className="px-4 min-h-[44px] rounded-[10px] text-sm font-medium text-transit-secondary bg-black/[0.04] hover:bg-black/[0.07] transition-colors"
        >
          Clear
        </button>
      </div>

      <p className="text-[10px] text-transit-secondary text-center">
        {APP_CONFIG.geocoder.attribution}
      </p>

      {/* Saved Places (Home / School / Work) */}
      <div className="pt-2 border-t border-black/[0.06] space-y-2">
        <span className="text-[11px] font-medium text-transit-secondary px-0.5 block">
          Saved places
          {destinationPin && ' (tap an empty slot to save To)'}
        </span>
        <div className="grid grid-cols-3 gap-1.5">
          {([
            { slot: 'home', label: 'Home', Icon: Home },
            { slot: 'school', label: 'School', Icon: GraduationCap },
            { slot: 'work', label: 'Work', Icon: Briefcase },
          ] as const).map(({ slot, label, Icon }) => {
            const saved = savedPlaces.find((p) => p.slot === slot);
            return (
              <div
                key={slot}
                className={`flex items-center rounded-[10px] border text-xs transition ${
                  saved
                    ? 'bg-white/90 border-black/[0.1] text-transit-text'
                    : 'bg-black/[0.03] border-dashed border-black/[0.12] text-transit-secondary'
                }`}
              >
                <button
                  type="button"
                  onClick={() => {
                    if (saved) {
                      if (!originPin) onSetOrigin(saved.coordinates, saved.label);
                      else onSetDestination(saved.coordinates, saved.label);
                    } else if (destinationPin && onSavePlace) {
                      onSavePlace(
                        slot,
                        destinationPin,
                        destinationLabel || formatPin(destinationPin)
                      );
                    }
                  }}
                  disabled={!saved && !destinationPin}
                  className="flex-1 min-w-0 flex items-center gap-1.5 px-2 py-2 text-left disabled:opacity-50"
                  title={
                    saved
                      ? `${label}: ${saved.label}`
                      : destinationPin
                      ? `Save current destination as ${label}`
                      : `Set a destination first to save ${label}`
                  }
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate font-medium">
                    {saved ? label : `+ ${label}`}
                  </span>
                </button>
                {saved && onRemoveSavedPlace && (
                  <button
                    type="button"
                    onClick={() => onRemoveSavedPlace(slot)}
                    aria-label={`Remove saved ${label}`}
                    className="pr-1.5 pl-0.5 py-2 text-transit-tertiary hover:text-transit-text"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent Trips */}
      {recentTrips.length > 0 && onSelectRecentTrip && (
        <div className="pt-2 border-t border-black/[0.06] space-y-2">
          <div className="flex items-center justify-between px-0.5">
            <span className="text-[11px] font-medium text-transit-secondary flex items-center gap-1">
              <Clock className="w-3 h-3" />
              Recent trips
            </span>
            <div className="flex items-center gap-2.5">
              {onOpenCommuteStats && (
                <button
                  type="button"
                  onClick={onOpenCommuteStats}
                  className="text-[11px] text-accent hover:underline font-medium inline-flex items-center gap-1"
                >
                  <BarChart3 className="w-3 h-3" />
                  Stats
                </button>
              )}
              {onClearRecentTrips && (
                <button
                  type="button"
                  onClick={onClearRecentTrips}
                  className="text-[11px] text-transit-secondary hover:text-transit-text font-medium"
                >
                  Clear
                </button>
              )}
            </div>
          </div>
          <div className="glass-card rounded-[12px] border divide-y divide-black/[0.06] overflow-hidden">
            {recentTrips.map((trip) => (
              <button
                key={trip.id}
                type="button"
                onClick={() => onSelectRecentTrip(trip)}
                className="w-full text-left px-3 py-2.5 text-xs hover:bg-black/[0.03] transition-colors flex items-center gap-2 min-h-[40px]"
              >
                <Clock className="w-3.5 h-3.5 text-transit-tertiary shrink-0" />
                <span className="truncate text-transit-text font-medium">
                  {trip.originLabel} → {trip.destinationLabel}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function SuggestionDropdown({
  localMatches,
  suggestions,
  loading,
  onSelectLocal,
  onSelect,
}: {
  localMatches: LocalLandmark[];
  suggestions: PhotonFeature[];
  loading: boolean;
  onSelectLocal: (lm: LocalLandmark) => void;
  onSelect: (f: PhotonFeature) => void;
}) {
  return (
    <div className="popover-enter glass-panel absolute top-full left-0 right-0 mt-2 rounded-[14px] border z-50 overflow-hidden max-h-56 overflow-y-auto apple-scrollbar">
      {localMatches.map((lm) => (
        <button
          key={lm.name}
          type="button"
          className="w-full text-left px-3 py-2.5 text-xs bg-accent/[0.04] hover:bg-accent/[0.09] border-b border-black/[0.05] flex items-center justify-between gap-2"
          onMouseDown={() => onSelectLocal(lm)}
        >
          <div className="min-w-0">
            <span className="font-semibold text-transit-text block truncate">
              {lm.name}
            </span>
            <span className="text-transit-secondary text-[11px] block truncate">
              {lm.area}, Iligan City
            </span>
          </div>
          <span className="text-[10px] font-medium text-accent shrink-0">
            Landmark
          </span>
        </button>
      ))}
      {loading && (
        <div className="px-3 py-2.5 space-y-2.5" aria-label="Searching places">
          <div className="space-y-1.5">
            <div className="h-3 w-2/3 rounded-full shimmer-bar" />
            <div className="h-2.5 w-1/2 rounded-full shimmer-bar" />
          </div>
          <div className="space-y-1.5">
            <div className="h-3 w-3/4 rounded-full shimmer-bar" />
            <div className="h-2.5 w-2/5 rounded-full shimmer-bar" />
          </div>
        </div>
      )}
      {suggestions.map((f, i) => (
        <button
          key={i}
          type="button"
          className="w-full text-left px-3 py-2.5 text-xs hover:bg-black/[0.04] border-b border-black/[0.05] last:border-0"
          onMouseDown={() => onSelect(f)}
        >
          <span className="font-semibold text-transit-text block truncate">
            {f.properties.name ?? f.properties.street ?? 'Place'}
          </span>
          {(f.properties.street || f.properties.city) && (
            <span className="text-transit-secondary text-[11px] block truncate">
              {[f.properties.street, f.properties.city].filter(Boolean).join(', ')}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

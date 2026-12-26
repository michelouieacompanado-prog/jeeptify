'use client';

import React, { useState, useMemo, useCallback } from 'react';
import { DirectoryRouteEntry, LngLat, Route } from '@/lib/types';
import { findNearbyRoutes, NEARBY_RADIUS_M } from '@/lib/nearby';
import { RouteCard } from './RouteCard';
import { Search, X, Info, LocateFixed, AlertCircle } from 'lucide-react';

interface RouteListProps {
  routes: Route[];
  directory: DirectoryRouteEntry[];
  selectedRoute: Route | null;
  favoriteCodes: string[];
  onToggleFavorite: (code: string) => void;
  onSelectRoute: (route: Route | null) => void;
  onHoverRoute?: (route: Route | null) => void;
  onOpenAbout?: () => void;
  onOpenFareTable?: () => void;
  fareTableLabel?: string;
  aboutLabel?: string;
  nearMeLabel?: string;
}

function compareCodes(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

export function RouteList({
  routes,
  directory,
  selectedRoute,
  favoriteCodes,
  onToggleFavorite,
  onSelectRoute,
  onHoverRoute,
  onOpenAbout,
  onOpenFareTable,
  fareTableLabel = 'Fare table',
  aboutLabel = 'About & Data',
  nearMeLabel = 'Near me',
}: RouteListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<string>('all');
  const [unmappedMessage, setUnmappedMessage] =
    useState<DirectoryRouteEntry | null>(null);

  // "Jeepneys Near Me" state
  const [nearbyActive, setNearbyActive] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [nearbyError, setNearbyError] = useState<string | null>(null);
  const [nearbyPoint, setNearbyPoint] = useState<LngLat | null>(null);

  const favoriteSet = useMemo(
    () => new Set(favoriteCodes.map((c) => c.toUpperCase())),
    [favoriteCodes]
  );

  // Map GeoJSON routes by uppercase code
  const mappedByCode = useMemo(() => {
    const map = new Map<string, Route>();
    for (const r of routes) {
      map.set(r.code.toUpperCase(), r);
    }
    return map;
  }, [routes]);

  // Combine directory entries with any mapped GeoJSON routes not in directory
  const allEntries = useMemo(() => {
    const map = new Map<string, DirectoryRouteEntry>();
    for (const d of directory) {
      map.set(d.code.toUpperCase(), d);
    }
    for (const r of routes) {
      const key = r.code.toUpperCase();
      if (!map.has(key)) {
        map.set(key, {
          code: r.code,
          name: r.name,
          group: r.group,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => compareCodes(a.code, b.code));
  }, [directory, routes]);

  // Extract distinct groups for filter chips
  const groups = useMemo(() => {
    const set = new Set<string>();
    allEntries.forEach((e) => {
      if (e.group) set.add(e.group);
    });
    return Array.from(set).sort(compareCodes);
  }, [allEntries]);

  // Compute nearby route distances when active
  const nearbyDistanceByCode = useMemo(() => {
    const map = new Map<string, number>();
    if (!nearbyActive || !nearbyPoint) return map;
    for (const match of findNearbyRoutes(nearbyPoint, routes, NEARBY_RADIUS_M)) {
      map.set(match.route.code.toUpperCase(), match.distanceMeters);
    }
    return map;
  }, [nearbyActive, nearbyPoint, routes]);

  const handleToggleNearby = useCallback(() => {
    if (nearbyActive) {
      setNearbyActive(false);
      setNearbyPoint(null);
      setNearbyError(null);
      return;
    }

    if (!navigator.geolocation) {
      setNearbyError('Geolocation is not supported by your browser.');
      return;
    }

    setIsLocating(true);
    setNearbyError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const pt: LngLat = [pos.coords.longitude, pos.coords.latitude];
        setNearbyPoint(pt);
        setNearbyActive(true);
      },
      (err) => {
        setIsLocating(false);
        if (
          window.location.protocol !== 'https:' &&
          window.location.hostname !== 'localhost'
        ) {
          setNearbyError('Location requires HTTPS. Open on localhost or HTTPS.');
        } else {
          setNearbyError(`Location unavailable (${err.message}).`);
        }
      },
      { timeout: 8000, enableHighAccuracy: true }
    );
  }, [nearbyActive]);

  // Filter and sort entries (favorites pinned to top; nearby sorted by distance)
  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allEntries.filter((entry) => {
      const upper = entry.code.toUpperCase();
      const mapped = mappedByCode.get(upper);
      const name = mapped?.name ?? entry.name;

      if (nearbyActive && !nearbyDistanceByCode.has(upper)) {
        return false;
      }

      const matchesSearch =
        q === '' ||
        entry.code.toLowerCase().includes(q) ||
        name.toLowerCase().includes(q);
      const matchesGroup =
        selectedGroup === 'all' ||
        (selectedGroup === 'favorites'
          ? favoriteSet.has(upper)
          : entry.group === selectedGroup);

      return matchesSearch && matchesGroup;
    });

    list.sort((a, b) => {
      const upperA = a.code.toUpperCase();
      const upperB = b.code.toUpperCase();
      if (nearbyActive) {
        const dA = nearbyDistanceByCode.get(upperA) ?? Infinity;
        const dB = nearbyDistanceByCode.get(upperB) ?? Infinity;
        if (dA !== dB) return dA - dB;
      }
      const favA = favoriteSet.has(upperA);
      const favB = favoriteSet.has(upperB);
      if (favA !== favB) return favA ? -1 : 1;
      return compareCodes(a.code, b.code);
    });

    return list;
  }, [
    allEntries,
    mappedByCode,
    searchQuery,
    selectedGroup,
    favoriteSet,
    nearbyActive,
    nearbyDistanceByCode,
  ]);

  return (
    <div className="flex flex-col gap-3">
      {/* Search Bar + Near Me Button */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-transit-secondary pointer-events-none" />
          <input
            type="text"
            data-search-input="true"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search routes (e.g. 6B)..."
            className="w-full h-11 pl-10 pr-9 rounded-[11px] bg-white/65 hover:bg-white/80 focus:bg-white/95 text-sm text-transit-text placeholder:text-transit-secondary border border-black/[0.08] shadow-[inset_0_1px_2px_rgba(0,0,0,0.03)] focus:border-accent/60 focus:outline-none transition-all"
            aria-label="Search jeepney routes or code"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-transit-secondary hover:text-transit-text"
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={handleToggleNearby}
          disabled={isLocating}
          aria-pressed={nearbyActive}
          title="Jeepneys near me (within 300 m)"
          className={`h-11 px-3 rounded-[11px] border text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-all ${
            nearbyActive
              ? 'bg-accent text-white border-accent shadow-subtle'
              : 'bg-white/75 text-transit-text border-black/[0.08] hover:bg-white'
          }`}
        >
          <LocateFixed
            className={`w-4 h-4 ${isLocating ? 'animate-pulse' : ''}`}
          />
          <span className="hidden sm:inline">{nearMeLabel}</span>
        </button>
      </div>

      {nearbyError && (
        <div className="flex items-start gap-1.5 text-xs text-rose-800 bg-rose-50/90 border border-rose-200/80 rounded-control px-2.5 py-2">
          <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
          <span>{nearbyError}</span>
        </div>
      )}

      {nearbyActive && (
        <div className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-control bg-accent/10 text-accent font-medium">
          <span>
            Routes within {NEARBY_RADIUS_M} m ({filteredEntries.length})
          </span>
          <button
            type="button"
            onClick={handleToggleNearby}
            className="hover:underline font-semibold"
          >
            Clear
          </button>
        </div>
      )}

      {/* Group & Favorites Filter Chips */}
      {groups.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
          <button
            type="button"
            onClick={() => setSelectedGroup('all')}
            className={`px-3 py-1.5 rounded-full border transition-all shrink-0 font-medium ${
              selectedGroup === 'all'
                ? 'bg-transit-text text-white border-transparent'
                : 'bg-white/80 text-transit-secondary border-black/[0.08] hover:bg-white'
            }`}
          >
            All ({allEntries.length})
          </button>
          {favoriteCodes.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedGroup('favorites')}
              className={`px-3 py-1.5 rounded-full border transition-all shrink-0 font-medium ${
                selectedGroup === 'favorites'
                  ? 'bg-amber-500 text-white border-transparent'
                  : 'bg-white/80 text-transit-secondary border-black/[0.08] hover:bg-white'
              }`}
            >
              Starred ({favoriteCodes.length})
            </button>
          )}
          {groups.map((group) => (
            <button
              type="button"
              key={group}
              onClick={() => setSelectedGroup(group)}
              className={`px-3 py-1.5 rounded-full border transition-all shrink-0 font-medium ${
                selectedGroup === group
                  ? 'bg-transit-text text-white border-transparent'
                  : 'bg-white/80 text-transit-secondary border-black/[0.08] hover:bg-white'
              }`}
            >
              Group {group}
            </button>
          ))}
        </div>
      )}

      {/* Unmapped route notice when tapped */}
      {unmappedMessage && (
        <div className="flex items-center justify-between gap-2 p-3 rounded-[12px] bg-black/[0.04] border border-black/[0.08] text-xs">
          <div className="flex items-center gap-2 text-transit-text">
            <Info className="w-4 h-4 text-transit-secondary shrink-0" />
            <span>
              <strong>
                ({unmappedMessage.code}) {unmappedMessage.name}
              </strong>{' '}
              — No data available yet.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setUnmappedMessage(null)}
            aria-label="Dismiss message"
            className="text-transit-secondary hover:text-transit-text p-1"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Routes List (Grouped Inset Apple-style) */}
      <div>
        {allEntries.length === 0 ? (
          <div className="py-8 px-4 text-center rounded-card border border-black/[0.06] bg-black/[0.02] space-y-1.5">
            <p className="text-sm font-medium text-transit-text">
              No jeepney routes available
            </p>
            <p className="text-xs text-transit-secondary leading-relaxed">
              Add valid <code className="font-mono">(CODE) Name.geojson</code>{' '}
              files to <code className="font-mono">Jeepney Routes (GeoJSON)</code>{' '}
              and restart the app.
            </p>
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="py-8 text-center text-transit-secondary text-sm">
            {nearbyActive
              ? `No jeepney route passes within ${NEARBY_RADIUS_M} m of your location.`
              : `No routes matching "${searchQuery}".`}
          </div>
        ) : (
          <div className="rounded-[14px] bg-white/75 backdrop-blur-md border border-black/[0.08] ring-1 ring-inset ring-white/70 divide-y divide-black/[0.06] overflow-hidden shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
            {filteredEntries.map((entry) => {
              const upper = entry.code.toUpperCase();
              const mapped = mappedByCode.get(upper) ?? null;
              return (
                <RouteCard
                  key={entry.code}
                  entry={entry}
                  mappedRoute={mapped}
                  isSelected={Boolean(mapped && selectedRoute?.code === mapped.code)}
                  isFavorite={favoriteSet.has(upper)}
                  distanceMeters={nearbyDistanceByCode.get(upper)}
                  onToggleFavorite={
                    mapped ? () => onToggleFavorite(mapped.code) : undefined
                  }
                  onHover={onHoverRoute}
                  onSelect={() => {
                    if (!mapped) {
                      onSelectRoute(null);
                      setUnmappedMessage(entry);
                    } else {
                      setUnmappedMessage(null);
                      onSelectRoute(
                        selectedRoute?.code === mapped.code ? null : mapped
                      );
                    }
                  }}
                />
              );
            })}
          </div>
        )}
      </div>

      {/* Footer indicator */}
      <div className="pt-3 border-t border-black/[0.06] flex items-center justify-between gap-2 text-xs text-transit-secondary">
        <span>
          Mapped: {routes.length}/{allEntries.length}
        </span>
        <div className="flex items-center gap-3">
          {onOpenFareTable && (
            <button
              type="button"
              onClick={onOpenFareTable}
              className="text-accent hover:underline font-medium"
            >
              {fareTableLabel}
            </button>
          )}
          {onOpenAbout && (
            <button
              type="button"
              onClick={onOpenAbout}
              className="text-accent hover:underline font-medium"
            >
              {aboutLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

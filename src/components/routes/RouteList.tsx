'use client';

import React, { useState, useMemo } from 'react';
import { DirectoryRouteEntry, Route } from '@/lib/types';
import { RouteCard } from './RouteCard';
import { Search, X, Info } from 'lucide-react';

interface RouteListProps {
  routes: Route[];
  directory: DirectoryRouteEntry[];
  selectedRoute: Route | null;
  onSelectRoute: (route: Route | null) => void;
  onOpenAbout?: () => void;
}

function compareCodes(a: string, b: string): number {
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' });
}

export function RouteList({
  routes,
  directory,
  selectedRoute,
  onSelectRoute,
  onOpenAbout,
}: RouteListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<string>('all');
  const [unmappedMessage, setUnmappedMessage] = useState<DirectoryRouteEntry | null>(
    null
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

  // Filter entries by search query and group
  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allEntries.filter((entry) => {
      const mapped = mappedByCode.get(entry.code.toUpperCase());
      const name = mapped?.name ?? entry.name;
      const matchesSearch =
        q === '' ||
        entry.code.toLowerCase().includes(q) ||
        name.toLowerCase().includes(q);
      const matchesGroup =
        selectedGroup === 'all' || entry.group === selectedGroup;
      return matchesSearch && matchesGroup;
    });
  }, [allEntries, mappedByCode, searchQuery, selectedGroup]);

  return (
    <div className="flex flex-col gap-3">
      {/* Search Bar */}
      <div className="relative">
        <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-transit-secondary pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search jeepney routes or code (e.g. 6B)..."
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

      {/* Group Filter Chips */}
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
              Add valid <code className="font-mono">(CODE) Name.geojson</code> files
              to <code className="font-mono">Jeepney Routes (GeoJSON)</code> and restart the app.
            </p>
          </div>
        ) : filteredEntries.length === 0 ? (
          <div className="py-8 text-center text-transit-secondary text-sm">
            No routes matching &ldquo;{searchQuery}&rdquo;.
          </div>
        ) : (
          <div className="rounded-[14px] bg-white/75 backdrop-blur-md border border-black/[0.08] ring-1 ring-inset ring-white/70 divide-y divide-black/[0.06] overflow-hidden shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
            {filteredEntries.map((entry) => {
              const mapped = mappedByCode.get(entry.code.toUpperCase()) ?? null;
              return (
                <RouteCard
                  key={entry.code}
                  entry={entry}
                  mappedRoute={mapped}
                  isSelected={Boolean(mapped && selectedRoute?.code === mapped.code)}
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
      <div className="pt-3 border-t border-black/[0.06] flex items-center justify-between text-xs text-transit-secondary">
        <span>
          Mapped routes: {routes.length} of {allEntries.length}
        </span>
        {onOpenAbout && (
          <button
            type="button"
            onClick={onOpenAbout}
            className="text-accent hover:underline font-medium"
          >
            About &amp; Data
          </button>
        )}
      </div>
    </div>
  );
}

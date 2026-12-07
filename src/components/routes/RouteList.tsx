'use client';

import React, { useState, useMemo } from 'react';
import { Route } from '@/lib/types';
import { RouteCard } from './RouteCard';
import { Search, X } from 'lucide-react';

interface RouteListProps {
  routes: Route[];
  selectedRoute: Route | null;
  onSelectRoute: (route: Route | null) => void;
  onOpenAbout?: () => void;
}

export function RouteList({
  routes,
  selectedRoute,
  onSelectRoute,
  onOpenAbout,
}: RouteListProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<string>('all');

  // Extract distinct groups for filter chips
  const groups = useMemo(() => {
    const set = new Set<string>();
    routes.forEach((r) => {
      if (r.group) set.add(r.group);
    });
    return Array.from(set).sort();
  }, [routes]);

  // Filter routes by search query and group
  const filteredRoutes = useMemo(() => {
    return routes.filter((route) => {
      const matchesSearch =
        searchQuery === '' ||
        route.code.toLowerCase().includes(searchQuery.toLowerCase()) ||
        route.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (route.terminals &&
          (route.terminals[0].toLowerCase().includes(searchQuery.toLowerCase()) ||
            route.terminals[1].toLowerCase().includes(searchQuery.toLowerCase())));

      const matchesGroup =
        selectedGroup === 'all' || route.group === selectedGroup;

      return matchesSearch && matchesGroup;
    });
  }, [routes, searchQuery, selectedGroup]);

  return (
    <div className="flex flex-col gap-3">
      {/* Search Bar ("Where to?") */}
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
            onClick={() => setSearchQuery('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-transit-secondary hover:text-transit-text"
            aria-label="Clear search"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Group / Zone Filter Chips */}
      {groups.length > 1 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar text-xs">
          <button
            onClick={() => setSelectedGroup('all')}
            className={`px-3 py-1.5 rounded-full border transition-all shrink-0 font-medium ${
              selectedGroup === 'all'
                ? 'bg-transit-text text-white border-transparent'
                : 'bg-white text-transit-secondary border-black/[0.08] hover:bg-black/[0.02]'
            }`}
          >
            All ({routes.length})
          </button>
          {groups.map((group) => (
            <button
              key={group}
              onClick={() => setSelectedGroup(group)}
              className={`px-3 py-1.5 rounded-full border transition-all shrink-0 font-medium ${
                selectedGroup === group
                  ? 'bg-transit-text text-white border-transparent'
                  : 'bg-white text-transit-secondary border-black/[0.08] hover:bg-black/[0.02]'
              }`}
            >
              Group {group}
            </button>
          ))}
        </div>
      )}

      {/* Selected Route Header Bar if a route is active */}
      {selectedRoute && (
        <div className="flex items-center justify-between p-2.5 rounded-card bg-accent/10 border border-accent/20">
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-accent">Active Route:</span>
            <span className="text-xs font-bold text-transit-text">
              ({selectedRoute.code}) {selectedRoute.name}
            </span>
          </div>
          <button
            onClick={() => onSelectRoute(null)}
            className="text-xs font-medium text-accent hover:underline flex items-center gap-1"
          >
            Show All
          </button>
        </div>
      )}

      {/* Routes List (Grouped Inset Apple-style) */}
      <div>
        {routes.length === 0 ? (
          <div className="py-8 px-4 text-center rounded-card border border-black/[0.06] bg-black/[0.02] space-y-1.5">
            <p className="text-sm font-medium text-transit-text">
              No jeepney routes available
            </p>
            <p className="text-xs text-transit-secondary leading-relaxed">
              Add valid <code className="font-mono">(CODE) Name.geojson</code> files
              to <code className="font-mono">Jeepney Routes (GeoJSON)</code> and restart the app.
            </p>
          </div>
        ) : filteredRoutes.length === 0 ? (
          <div className="py-8 text-center text-transit-secondary text-sm">
            No routes matching &ldquo;{searchQuery}&rdquo;.
          </div>
        ) : (
          <div className="rounded-[14px] bg-white/75 backdrop-blur-md border border-black/[0.08] ring-1 ring-inset ring-white/70 divide-y divide-black/[0.06] overflow-hidden shadow-[0_2px_8px_rgba(0,0,0,0.04)]">
            {filteredRoutes.map((route) => (
              <RouteCard
                key={route.code}
                route={route}
                isSelected={selectedRoute?.code === route.code}
                onSelect={() =>
                  onSelectRoute(selectedRoute?.code === route.code ? null : route)
                }
              />
            ))}
          </div>
        )}
      </div>

      {/* Provenance footer indicator */}
      <div className="pt-4 border-t border-black/[0.06] flex items-center justify-between text-xs text-transit-secondary">
        <span>Covered routes: {routes.length} of about 54</span>
        {onOpenAbout && (
          <button
            onClick={onOpenAbout}
            className="text-accent hover:underline font-medium"
          >
            About & Data
          </button>
        )}
      </div>
    </div>
  );
}

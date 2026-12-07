'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import maplibregl, { Map as MapLibreMap, LngLatBounds } from 'maplibre-gl';
import { Route, LngLat } from '@/lib/types';
import { APP_CONFIG, getRouteColor } from '@/lib/config';
import { getPointAtDistanceKm, projectPointToLine } from '@/lib/geo';
import type { TripResult } from '@/lib/find-rides';
import {
  Navigation,
  Layers,
  Info,
  AlertCircle,
  Plus,
  Minus,
} from 'lucide-react';

// Local OpenFreeMap Positron-derived styles in public/
const STYLE_URLS: Record<'light' | 'muted', string> = {
  light: '/map-style.json',
  muted: '/map-style-muted.json',
};

const LINE_WIDTH = 5;
const CASING_WIDTH = LINE_WIDTH + 3; // 1.5 px white casing each side

interface MapContainerProps {
  routes: Route[];
  selectedRoute: Route | null;
  onSelectRoute: (route: Route | null) => void;
  onOpenAbout?: () => void;
  boardKm?: number;
  alightKm?: number;
  onMapClickRoutePoint?: (km: number) => void;
  /** Trip mode: map click drops an origin or destination pin */
  awaitingPin?: 'origin' | 'destination' | null;
  onMapPinDrop?: (coord: LngLat, field: 'origin' | 'destination') => void;
  /** Trip result to draw on map (multi-leg ride segments + dashed walking lines) */
  tripResult?: TripResult | null;
  originPin?: LngLat | null;
  destinationPin?: LngLat | null;
  isPanelCollapsed?: boolean;
}

export function MapContainer({
  routes,
  selectedRoute,
  onSelectRoute,
  onOpenAbout,
  boardKm,
  alightKm,
  onMapClickRoutePoint,
  awaitingPin,
  onMapPinDrop,
  tripResult,
  originPin,
  destinationPin,
  isPanelCollapsed = false,
}: MapContainerProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const boardMarkerRef = useRef<maplibregl.Marker | null>(null);
  const alightMarkerRef = useRef<maplibregl.Marker | null>(null);
  const originPinMarkerRef = useRef<maplibregl.Marker | null>(null);
  const destPinMarkerRef = useRef<maplibregl.Marker | null>(null);
  const tripMarkersRef = useRef<maplibregl.Marker[]>([]);

  const [styleMode, setStyleMode] = useState<'light' | 'muted'>('light');
  const [showAllRoutes, setShowAllRoutes] = useState(false);
  const [showLayersMenu, setShowLayersMenu] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [showFareNotice, setShowFareNotice] = useState(false);

  const routesRef = useRef(routes);
  const selectedRouteRef = useRef(selectedRoute);
  const showAllRoutesRef = useRef(showAllRoutes);
  const onMapClickRoutePointRef = useRef(onMapClickRoutePoint);
  const awaitingPinRef = useRef(awaitingPin);
  const onMapPinDropRef = useRef(onMapPinDrop);

  useEffect(() => { routesRef.current = routes; }, [routes]);
  useEffect(() => { selectedRouteRef.current = selectedRoute; }, [selectedRoute]);
  useEffect(() => { showAllRoutesRef.current = showAllRoutes; }, [showAllRoutes]);
  useEffect(() => { onMapClickRoutePointRef.current = onMapClickRoutePoint; }, [onMapClickRoutePoint]);
  useEffect(() => { awaitingPinRef.current = awaitingPin; }, [awaitingPin]);
  useEffect(() => { onMapPinDropRef.current = onMapPinDrop; }, [onMapPinDrop]);

  const renderRouteLayers = useCallback(
    (
      map: MapLibreMap,
      theRoutes: Route[],
      theSelected: Route | null,
      showAll: boolean
    ) => {
      if (!map.isStyleLoaded()) return;

      theRoutes.forEach((route) => {
        const sourceId = `route-src-${route.code}`;
        const casingId = `route-casing-${route.code}`;
        const lineId = `route-line-${route.code}`;

        const color = route.color || getRouteColor(route.code);
        const isSelected = theSelected ? theSelected.code === route.code : false;

        // Draw only the selected route (no faded lines for other routes).
        // When nothing is selected, routes remain hidden unless "Show all routes" is enabled.
        const isVisible = theSelected ? isSelected : showAll;
        const visibility = isVisible ? 'visible' : 'none';

        const lineOpacity = isSelected ? 1.0 : 0.9;
        const lineWidth = LINE_WIDTH;

        const segments =
          route.displaySegments && route.displaySegments.length > 0
            ? route.displaySegments
            : [route.coordinates];

        const geojsonData: GeoJSON.Feature<GeoJSON.LineString | GeoJSON.MultiLineString> =
          segments.length === 1
            ? {
                type: 'Feature',
                properties: { code: route.code, name: route.name },
                geometry: { type: 'LineString', coordinates: segments[0] },
              }
            : {
                type: 'Feature',
                properties: { code: route.code, name: route.name },
                geometry: { type: 'MultiLineString', coordinates: segments },
              };

        if (map.getSource(sourceId)) {
          (map.getSource(sourceId) as maplibregl.GeoJSONSource).setData(geojsonData);
        } else {
          map.addSource(sourceId, { type: 'geojson', data: geojsonData });

          map.addLayer({
            id: casingId,
            type: 'line',
            source: sourceId,
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
              visibility,
            },
            paint: {
              'line-color': '#ffffff',
              'line-width': CASING_WIDTH,
              'line-opacity': lineOpacity,
            },
          });

          map.addLayer({
            id: lineId,
            type: 'line',
            source: sourceId,
            layout: {
              'line-cap': 'round',
              'line-join': 'round',
              visibility,
            },
            paint: {
              'line-color': color,
              'line-width': lineWidth,
              'line-opacity': lineOpacity,
            },
          });
        }

        if (map.getLayer(casingId)) {
          map.setLayoutProperty(casingId, 'visibility', visibility);
          map.setPaintProperty(casingId, 'line-opacity', lineOpacity);
        }
        if (map.getLayer(lineId)) {
          map.setLayoutProperty(lineId, 'visibility', visibility);
          map.setPaintProperty(lineId, 'line-opacity', lineOpacity);
          map.setPaintProperty(lineId, 'line-width', lineWidth);
          if (isSelected) {
            map.moveLayer(casingId);
            map.moveLayer(lineId);
          }
        }
      });
    },
    []
  );

  /** Render (or remove) the multi-leg trip result layers: each leg in its route color + dashed walk lines */
  const renderTripLayers = useCallback(
    (
      map: MapLibreMap,
      trip: TripResult | null | undefined,
      origin: LngLat | null | undefined,
      destination: LngLat | null | undefined
    ) => {
      if (!map.isStyleLoaded()) return;

      const WALK_SRC = 'trip-walk-src';
      const WALK_LINE = 'trip-walk-line';

      // Clean up up to 3 previous legs
      for (let idx = 0; idx < 3; idx++) {
        const lineId = `trip-leg-line-${idx}`;
        const casingId = `trip-leg-casing-${idx}`;
        const srcId = `trip-leg-src-${idx}`;
        if (map.getLayer(lineId)) map.removeLayer(lineId);
        if (map.getLayer(casingId)) map.removeLayer(casingId);
        if (map.getSource(srcId)) map.removeSource(srcId);
      }
      if (map.getLayer(WALK_LINE)) map.removeLayer(WALK_LINE);
      if (map.getSource(WALK_SRC)) map.removeSource(WALK_SRC);

      tripMarkersRef.current.forEach((m) => m.remove());
      tripMarkersRef.current = [];

      if (!trip || !origin || !destination || trip.legs.length === 0) return;

      // Dashed walk lines: origin -> leg[0].board, transfer walks, last.alight -> destination
      const walkFeatures: GeoJSON.Feature<GeoJSON.LineString>[] = [
        {
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: [origin, trip.legs[0].boardPoint],
          },
        },
      ];

      for (let i = 1; i < trip.legs.length; i++) {
        walkFeatures.push({
          type: 'Feature',
          properties: {},
          geometry: {
            type: 'LineString',
            coordinates: [trip.legs[i - 1].alightPoint, trip.legs[i].boardPoint],
          },
        });
      }

      const lastLeg = trip.legs[trip.legs.length - 1];
      walkFeatures.push({
        type: 'Feature',
        properties: {},
        geometry: {
          type: 'LineString',
          coordinates: [lastLeg.alightPoint, destination],
        },
      });

      map.addSource(WALK_SRC, {
        type: 'geojson',
        data: {
          type: 'FeatureCollection',
          features: walkFeatures,
        },
      });
      map.addLayer({
        id: WALK_LINE,
        type: 'line',
        source: WALK_SRC,
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: {
          'line-color': '#6B7280',
          'line-width': 2.5,
          'line-opacity': 0.8,
          'line-dasharray': [2, 3],
        },
      });

      // Draw each ride leg in its route color (5 px + white casing, no line-offset)
      trip.legs.forEach((leg, idx) => {
        const srcId = `trip-leg-src-${idx}`;
        const casingId = `trip-leg-casing-${idx}`;
        const lineId = `trip-leg-line-${idx}`;

        map.addSource(srcId, {
          type: 'geojson',
          data: {
            type: 'Feature',
            properties: { routeCode: leg.routeCode },
            geometry: { type: 'LineString', coordinates: leg.rideCoords },
          },
        });
        map.addLayer({
          id: casingId,
          type: 'line',
          source: srcId,
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': '#ffffff', 'line-width': CASING_WIDTH, 'line-opacity': 1 },
        });
        map.addLayer({
          id: lineId,
          type: 'line',
          source: srcId,
          layout: { 'line-cap': 'round', 'line-join': 'round' },
          paint: { 'line-color': leg.routeColor, 'line-width': LINE_WIDTH, 'line-opacity': 1 },
        });
      });

      // Boarding, transfer, and drop-off markers
      const makeTripPin = (label: string, bg: string) => {
        const el = document.createElement('div');
        el.className =
          'px-1.5 h-5 rounded-full border-2 border-white shadow-md flex items-center justify-center font-bold text-white text-[9px] select-none';
        el.style.backgroundColor = bg;
        el.textContent = label;
        return el;
      };

      tripMarkersRef.current.push(
        new maplibregl.Marker({
          element: makeTripPin(`Board ${trip.legs[0].routeCode}`, trip.legs[0].routeColor),
        })
          .setLngLat(trip.legs[0].boardPoint)
          .addTo(map)
      );

      for (let i = 1; i < trip.legs.length; i++) {
        tripMarkersRef.current.push(
          new maplibregl.Marker({
            element: makeTripPin(`Transfer ${trip.legs[i].routeCode}`, trip.legs[i].routeColor),
          })
            .setLngLat(trip.legs[i].boardPoint)
            .addTo(map)
        );
      }

      tripMarkersRef.current.push(
        new maplibregl.Marker({
          element: makeTripPin('Get off', '#374151'),
        })
          .setLngLat(lastLeg.alightPoint)
          .addTo(map)
      );

      // Fit map to trip
      const bounds = new LngLatBounds();
      bounds.extend(origin);
      bounds.extend(destination);
      trip.legs.forEach((leg) => leg.rideCoords.forEach((c) => bounds.extend(c)));
      const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 768;
      map.fitBounds(bounds, {
        padding: isDesktop
          ? { top: 80, bottom: 80, left: 420, right: 80 }
          : { top: 80, bottom: 320, left: 40, right: 40 },
        duration: 700,
        maxZoom: 16,
      });
    },
    []
  );

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = new maplibregl.Map({
      container: mapContainerRef.current,
      style: STYLE_URLS.light,
      center: APP_CONFIG.defaultCenter,
      zoom: APP_CONFIG.defaultZoom,
      minZoom: APP_CONFIG.minZoom,
      maxZoom: APP_CONFIG.maxZoom,
      attributionControl: false,
    });

    map.addControl(
      new maplibregl.AttributionControl({ compact: true }),
      'bottom-right'
    );

    map.on('load', () => {
      renderRouteLayers(
        map,
        routesRef.current,
        selectedRouteRef.current,
        showAllRoutesRef.current
      );
    });

    map.on('error', (e) => {
      console.error('MapLibre error:', e.error || e);
    });

    map.on('click', (e) => {
      const clicked: LngLat = [e.lngLat.lng, e.lngLat.lat];

      // Trip pin-drop mode takes priority
      const awaiting = awaitingPinRef.current;
      const pinDrop = onMapPinDropRef.current;
      if (awaiting && pinDrop) {
        pinDrop(clicked, awaiting);
        return;
      }

      // Route tap mode: project click onto selected route
      const route = selectedRouteRef.current;
      const onTap = onMapClickRoutePointRef.current;
      if (!route || !onTap) return;

      const projection = projectPointToLine(clicked, route.coordinates);
      if (projection && projection.distanceMeters <= 250) {
        onTap(projection.distanceAlongLineKm);
      }
    });

    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, [renderRouteLayers]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (map.isStyleLoaded()) {
      renderRouteLayers(map, routes, selectedRoute, tripResult ? false : showAllRoutes);
    } else {
      map.once('load', () =>
        renderRouteLayers(map, routes, selectedRoute, tripResult ? false : showAllRoutes)
      );
    }

    if (selectedRoute && selectedRoute.coordinates.length > 0) {
      const bounds = new LngLatBounds();
      const segs =
        selectedRoute.displaySegments && selectedRoute.displaySegments.length > 0
          ? selectedRoute.displaySegments
          : [selectedRoute.coordinates];
      segs.forEach((seg) =>
        seg.forEach((coord) => bounds.extend(coord as [number, number]))
      );
      const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 768;
      map.fitBounds(bounds, {
        padding: isDesktop
          ? { top: 80, bottom: 80, left: 420, right: 80 }
          : { top: 80, bottom: 300, left: 40, right: 40 },
        duration: 800,
        maxZoom: 15.5,
      });
    }
  }, [routes, selectedRoute, showAllRoutes, tripResult, renderRouteLayers]);

  // Trip layers: ride highlight + dashed walk lines
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (map.isStyleLoaded()) {
      renderTripLayers(map, tripResult, originPin, destinationPin);
    } else {
      map.once('load', () => renderTripLayers(map, tripResult, originPin, destinationPin));
    }
  }, [tripResult, originPin, destinationPin, renderTripLayers]);

  // Manage Board/Alight segment pins for the selected route
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    // Clear previous markers
    boardMarkerRef.current?.remove();
    alightMarkerRef.current?.remove();
    boardMarkerRef.current = null;
    alightMarkerRef.current = null;

    if (!selectedRoute || selectedRoute.coordinates.length < 2) return;

    const createPin = (label: string, bg: string, sizeClass = 'w-5 h-5 text-[10px]') => {
      const el = document.createElement('div');
      el.className = `${sizeClass} rounded-full border-2 border-white shadow-md flex items-center justify-center font-bold text-white select-none`;
      el.style.backgroundColor = bg;
      el.textContent = label;
      return el;
    };

    if (typeof boardKm === 'number' && typeof alightKm === 'number') {
      const isCustomSegment =
        Math.abs(boardKm) >= 0.05 ||
        Math.abs(alightKm - selectedRoute.lengthKm) >= 0.05;

      if (isCustomSegment) {
        const boardPt = getPointAtDistanceKm(selectedRoute.coordinates, boardKm);
        const alightPt = getPointAtDistanceKm(selectedRoute.coordinates, alightKm);

        if (boardPt) {
          boardMarkerRef.current = new maplibregl.Marker({
            element: createPin('On', '#059669', 'w-6 h-6 text-[9px]'),
          })
            .setLngLat(boardPt)
            .addTo(map);
        }
        if (alightPt) {
          alightMarkerRef.current = new maplibregl.Marker({
            element: createPin('Off', '#E11D48', 'w-6 h-6 text-[9px]'),
          })
            .setLngLat(alightPt)
            .addTo(map);
        }
      }
    }
  }, [selectedRoute, boardKm, alightKm]);

  // Origin and destination pin markers (trip mode)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    originPinMarkerRef.current?.remove();
    originPinMarkerRef.current = null;

    if (originPin) {
      const el = document.createElement('div');
      el.className = 'w-6 h-6 rounded-full border-2 border-white shadow-md flex items-center justify-center font-bold text-white text-[11px] select-none';
      el.style.backgroundColor = '#22c55e';
      el.textContent = 'A';
      originPinMarkerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat(originPin)
        .addTo(map);
    }
  }, [originPin]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    destPinMarkerRef.current?.remove();
    destPinMarkerRef.current = null;

    if (destinationPin) {
      const el = document.createElement('div');
      el.className = 'w-6 h-6 rounded-full border-2 border-white shadow-md flex items-center justify-center font-bold text-white text-[11px] select-none';
      el.style.backgroundColor = '#ef4444';
      el.textContent = 'B';
      destPinMarkerRef.current = new maplibregl.Marker({ element: el })
        .setLngLat(destinationPin)
        .addTo(map);
    }
  }, [destinationPin]);

  const switchMapStyle = useCallback(
    (nextMode: 'light' | 'muted') => {
      const map = mapRef.current;
      if (!map || nextMode === styleMode) return;
      setStyleMode(nextMode);
      map.setStyle(STYLE_URLS[nextMode]);
      map.once('style.load', () => {
        renderRouteLayers(
          map,
          routesRef.current,
          selectedRouteRef.current,
          showAllRoutesRef.current
        );
      });
    },
    [styleMode, renderRouteLayers]
  );

  const handleZoomIn = useCallback(() => {
    mapRef.current?.zoomIn({ duration: 250 });
  }, []);

  const handleZoomOut = useCallback(() => {
    mapRef.current?.zoomOut({ duration: 250 });
  }, []);

  const handleLocateMe = useCallback(() => {
    if (!navigator.geolocation) {
      setLocationError('Geolocation is not supported by your browser.');
      setTimeout(() => setLocationError(null), 4000);
      return;
    }
    setIsLocating(true);
    setLocationError(null);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        const userCoord: [number, number] = [
          pos.coords.longitude,
          pos.coords.latitude,
        ];
        mapRef.current?.flyTo({ center: userCoord, zoom: 15, duration: 1000 });

        const el = document.createElement('div');
        el.className = 'w-4 h-4 rounded-full border-2 border-white shadow-md';
        el.style.backgroundColor = '#0A84FF';
        el.style.boxShadow = '0 0 0 6px rgba(10,132,255,0.2)';
        new maplibregl.Marker({ element: el })
          .setLngLat(userCoord)
          .addTo(mapRef.current!);
      },
      (err) => {
        setIsLocating(false);
        if (
          window.location.protocol !== 'https:' &&
          window.location.hostname !== 'localhost'
        ) {
          setLocationError(
            'Location requires HTTPS. Use localhost or a secure URL.'
          );
        } else {
          setLocationError(`Location unavailable: ${err.message}`);
        }
        setTimeout(() => setLocationError(null), 5000);
      },
      { timeout: 8000, enableHighAccuracy: true }
    );
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden">
      {/* MapLibre canvas */}
      <div ref={mapContainerRef} className="absolute inset-0 w-full h-full" />

      {/* Awaiting pin indicator */}
      {awaitingPin && (
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none z-20">
          <div className="bg-blue-600 text-white text-xs font-semibold px-3 py-1.5 rounded-full shadow-lg animate-bounce">
            👆 Tap to set {awaitingPin === 'origin' ? 'starting point' : 'destination'}
          </div>
        </div>
      )}

      {/* Top-left: "Fares are estimates" chip */}
      <div
        className={`absolute top-4 left-4 z-10 flex flex-col items-start gap-2 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isPanelCollapsed ? 'md:left-[112px]' : 'md:left-[408px]'
        }`}
      >
        <button
          onClick={() => setShowFareNotice((v) => !v)}
          aria-expanded={showFareNotice}
          aria-label="Fare disclaimer"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/72 backdrop-blur-2xl backdrop-saturate-[180%] shadow-[0_6px_20px_rgba(0,0,0,0.1)] border border-black/[0.12] ring-1 ring-inset ring-white/75 text-xs font-medium text-transit-text hover:bg-white/90 transition-colors active:scale-95"
        >
          <Info className="w-3.5 h-3.5 text-transit-secondary" aria-hidden />
          Fares are estimates
        </button>

        {showFareNotice && (
          <div className="max-w-xs p-3.5 rounded-card bg-white/95 backdrop-blur-md shadow-float border border-black/[0.08] text-xs space-y-2">
            <div className="flex items-center gap-1.5 font-semibold text-transit-text">
              <AlertCircle className="w-4 h-4 text-amber-500" aria-hidden />
              Placeholder rates — not official
            </div>
            <p className="text-transit-secondary leading-relaxed">
              Fare calculations use placeholder rates pending LTFRB
              verification. Numbers shown are estimates for demonstration only.
            </p>
            {onOpenAbout && (
              <button
                onClick={() => {
                  setShowFareNotice(false);
                  onOpenAbout();
                }}
                className="text-accent hover:underline font-medium"
              >
                About &amp; data sources →
              </button>
            )}
          </div>
        )}
      </div>

      {/* Top-right: Layer options, Locate me, Zoom In / Out */}
      <div className="absolute top-4 right-4 z-10 flex flex-col gap-2.5 items-end">
        {/* Layers + Locate Me Pill */}
        <div className="flex flex-col bg-white/72 backdrop-blur-2xl backdrop-saturate-[180%] rounded-[12px] shadow-[0_10px_28px_rgba(0,0,0,0.12),0_2px_6px_rgba(0,0,0,0.06)] border border-black/[0.12] ring-1 ring-inset ring-white/75 overflow-hidden">
          <button
            onClick={() => setShowLayersMenu((v) => !v)}
            title="Map layers and options"
            aria-expanded={showLayersMenu}
            aria-label="Map layers and options"
            className={`w-11 h-11 flex items-center justify-center hover:bg-black/5 active:bg-black/10 transition-colors ${
              showLayersMenu ? 'bg-black/5 text-accent' : 'text-transit-secondary'
            }`}
          >
            <Layers className="w-5 h-5" aria-hidden />
          </button>
          <div className="h-px bg-transit-borderSubtle" />
          <button
            onClick={handleLocateMe}
            disabled={isLocating}
            title="Locate me"
            aria-label="Locate me"
            className={`w-11 h-11 flex items-center justify-center hover:bg-black/5 active:bg-black/10 transition-colors ${
              isLocating ? 'animate-pulse' : ''
            }`}
          >
            <Navigation
              className={`w-5 h-5 ${
                isLocating ? 'text-accent' : 'text-transit-secondary'
              }`}
              aria-hidden
            />
          </button>
        </div>

        {/* Zoom In / Out Pill */}
        <div className="flex flex-col bg-white/72 backdrop-blur-2xl backdrop-saturate-[180%] rounded-[12px] shadow-[0_10px_28px_rgba(0,0,0,0.12),0_2px_6px_rgba(0,0,0,0.06)] border border-black/[0.12] ring-1 ring-inset ring-white/75 overflow-hidden">
          <button
            onClick={handleZoomIn}
            title="Zoom in"
            aria-label="Zoom in"
            className="w-11 h-11 flex items-center justify-center hover:bg-black/5 active:bg-black/10 transition-colors text-transit-secondary"
          >
            <Plus className="w-5 h-5" aria-hidden />
          </button>
          <div className="h-px bg-transit-borderSubtle" />
          <button
            onClick={handleZoomOut}
            title="Zoom out"
            aria-label="Zoom out"
            className="w-11 h-11 flex items-center justify-center hover:bg-black/5 active:bg-black/10 transition-colors text-transit-secondary"
          >
            <Minus className="w-5 h-5" aria-hidden />
          </button>
        </div>

        {/* Layers Popover Menu */}
        {showLayersMenu && (
          <div className="w-56 p-3.5 rounded-card bg-white/95 backdrop-blur-md shadow-float border border-black/[0.08] text-xs space-y-3">
            <div className="font-semibold text-transit-text">Map Style</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => switchMapStyle('light')}
                className={`py-2 px-2.5 rounded-control border text-center font-medium transition-colors ${
                  styleMode === 'light'
                    ? 'bg-accent text-white border-accent'
                    : 'bg-white text-transit-text border-black/[0.08] hover:bg-black/[0.03]'
                }`}
              >
                Apple Light
              </button>
              <button
                onClick={() => switchMapStyle('muted')}
                className={`py-2 px-2.5 rounded-control border text-center font-medium transition-colors ${
                  styleMode === 'muted'
                    ? 'bg-accent text-white border-accent'
                    : 'bg-white text-transit-text border-black/[0.08] hover:bg-black/[0.03]'
                }`}
              >
                Muted Gray
              </button>
            </div>

            <div className="h-px bg-transit-borderSubtle" />

            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="font-medium text-transit-text">
                Show all routes
              </span>
              <input
                type="checkbox"
                checked={showAllRoutes}
                onChange={(e) => setShowAllRoutes(e.target.checked)}
                className="w-4 h-4 accent-[#007AFF] rounded cursor-pointer"
              />
            </label>
          </div>
        )}

        {locationError && (
          <div className="max-w-[220px] p-2.5 rounded-control bg-red-50 text-red-800 border border-red-200 text-xs shadow-float">
            {locationError}
          </div>
        )}
      </div>
    </div>
  );
}

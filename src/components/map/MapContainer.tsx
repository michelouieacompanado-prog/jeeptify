'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import maplibregl, { Map as MapLibreMap, LngLatBounds } from 'maplibre-gl';
import { Route, LngLat } from '@/lib/types';
import { APP_CONFIG, getRouteColor } from '@/lib/config';
import type { TripResult } from '@/lib/find-rides';
import { precomputeTransferGraph, TRANSFER_WALK_M } from '@/lib/find-rides';
import { haversineDistanceMeters } from '@/lib/geo';
import {
  ILIGAN_LANDMARKS,
  LandmarkCategory,
  LocalLandmark,
} from '@/lib/landmarks';
import { findNearbyRoutes, NEARBY_RADIUS_M, NearbyRouteMatch } from '@/lib/nearby';
import { Badge } from '@/components/ui/Badge';
import { WeatherChip, WeatherInfo } from './WeatherChip';
import {
  Navigation,
  Layers,
  Info,
  AlertCircle,
  Plus,
  Minus,
  X,
  ShoppingBag,
  GraduationCap,
  HeartPulse,
  Landmark,
  CornerUpRight,
  Compass,
  Home,
  MapPin,
} from 'lucide-react';

// Local OpenFreeMap-derived styles (Light, Muted, and Apple Dark) in public/
const STYLE_URLS: Record<'light' | 'muted' | 'dark', string> = {
  light: '/map-style.json',
  muted: '/map-style-muted.json',
  dark: '/map-style-dark.json',
};

const LINE_WIDTH = 5;
const CASING_WIDTH = LINE_WIDTH + 3; // 1.5 px white casing each side

interface MapContainerProps {
  routes: Route[];
  selectedRoute: Route | null;
  compareRoute?: Route | null;
  hoveredRoute?: Route | null;
  onSelectRoute: (route: Route | null) => void;
  onOpenAbout?: () => void;
  /** Trip mode: map click drops an origin or destination pin */
  awaitingPin?: 'origin' | 'destination' | null;
  onMapPinDrop?: (coord: LngLat, field: 'origin' | 'destination') => void;
  /** Trip result to draw on map (multi-leg ride segments + dashed walking lines) */
  tripResult?: TripResult | null;
  originPin?: LngLat | null;
  destinationPin?: LngLat | null;
  isPanelCollapsed?: boolean;
  hideTopChipsOnMobile?: boolean;
  mobileSheetSnap?: 'peek' | 'half' | 'full';
  onMapCardOpen?: () => void;
  hasSavedHome?: boolean;
  onTakeMeHome?: () => void;
  onRouteToLandmark?: (landmark: LocalLandmark) => void;
  onStyleModeChange?: (mode: 'light' | 'muted' | 'dark') => void;
  onWeatherChange?: (info: WeatherInfo) => void;
}

export function MapContainer({
  routes,
  selectedRoute,
  compareRoute = null,
  hoveredRoute = null,
  onSelectRoute,
  onOpenAbout,
  awaitingPin,
  onMapPinDrop,
  tripResult,
  originPin,
  destinationPin,
  isPanelCollapsed = false,
  hideTopChipsOnMobile = false,
  mobileSheetSnap = 'half',
  onMapCardOpen,
  hasSavedHome = false,
  onTakeMeHome,
  onRouteToLandmark,
  onStyleModeChange,
  onWeatherChange,
}: MapContainerProps) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const styleReadyRef = useRef(false);
  const originPinMarkerRef = useRef<maplibregl.Marker | null>(null);
  const destPinMarkerRef = useRef<maplibregl.Marker | null>(null);
  const tripMarkersRef = useRef<maplibregl.Marker[]>([]);
  const landmarkMarkersRef = useRef<maplibregl.Marker[]>([]);
  const transferMarkersRef = useRef<maplibregl.Marker[]>([]);
  const inspectMarkerRef = useRef<maplibregl.Marker | null>(null);

  const [styleMode, setStyleMode] = useState<'light' | 'muted' | 'dark'>('light');
  const [styleVersion, setStyleVersion] = useState(0);
  const [showAllRoutes, setShowAllRoutes] = useState(false);
  const [showLandmarks, setShowLandmarks] = useState(false);
  const [showTransferSpots, setShowTransferSpots] = useState(true);
  const [showLayersMenu, setShowLayersMenu] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [showFareNotice, setShowFareNotice] = useState(false);
  const [inspectMatches, setInspectMatches] = useState<NearbyRouteMatch[] | null>(null);
  const [inspectCoord, setInspectCoord] = useState<LngLat | null>(null);
  const [activeTransferSpot, setActiveTransferSpot] = useState<{
    coord: LngLat;
    connections: Array<{ route: Route; walkMeters: number }>;
  } | null>(null);
  const [activeCategory, setActiveCategory] = useState<LandmarkCategory | null>(null);
  const [selectedLandmark, setSelectedLandmark] = useState<LocalLandmark | null>(null);
  const [showResetView, setShowResetView] = useState(false);

  const routesRef = useRef(routes);
  const selectedRouteRef = useRef(selectedRoute);
  const compareRouteRef = useRef(compareRoute);
  const showAllRoutesRef = useRef(showAllRoutes);
  const awaitingPinRef = useRef(awaitingPin);
  const onMapPinDropRef = useRef(onMapPinDrop);
  const onMapCardOpenRef = useRef(onMapCardOpen);

  useEffect(() => { routesRef.current = routes; }, [routes]);
  useEffect(() => { selectedRouteRef.current = selectedRoute; }, [selectedRoute]);
  useEffect(() => { compareRouteRef.current = compareRoute; }, [compareRoute]);
  useEffect(() => { showAllRoutesRef.current = showAllRoutes; }, [showAllRoutes]);
  useEffect(() => { awaitingPinRef.current = awaitingPin; }, [awaitingPin]);
  useEffect(() => { onMapPinDropRef.current = onMapPinDrop; }, [onMapPinDrop]);
  useEffect(() => { onMapCardOpenRef.current = onMapCardOpen; }, [onMapCardOpen]);

  const renderRouteLayers = useCallback(
    (
      map: MapLibreMap,
      theRoutes: Route[],
      theSelected: Route | null,
      theCompare: Route | null,
      showAll: boolean,
      theHovered: Route | null = null
    ) => {
      if (!styleReadyRef.current) return;

      theRoutes.forEach((route) => {
        const sourceId = `route-src-${route.code}`;
        const casingId = `route-casing-${route.code}`;
        const lineId = `route-line-${route.code}`;

        const color = route.color || getRouteColor(route.code);
        const isSelected = theSelected ? theSelected.code === route.code : false;
        const isCompared = theCompare ? theCompare.code === route.code : false;
        const isHoveredPreview =
          !theSelected && !showAll && theHovered
            ? theHovered.code === route.code
            : false;

        // Draw only the selected route (and compared route if comparing), never faded lines.
        // When nothing is selected, allow subtle hover preview or "Show all routes".
        const isVisible = theSelected
          ? isSelected || isCompared
          : showAll || isHoveredPreview;
        const visibility = isVisible ? 'visible' : 'none';

        const lineOpacity = isSelected || isCompared ? 1.0 : isHoveredPreview ? 0.65 : 0.9;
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
          if (isCompared) {
            map.moveLayer(casingId);
            map.moveLayer(lineId);
          }
          if (isSelected) {
            map.moveLayer(casingId);
            map.moveLayer(lineId);
          }
        }
      });

      // Compare Mode dashed overlap stripe: keeps both routes solid on their own roads
      // while showing clean alternating two-color stripes wherever they share a road.
      const COMPARE_DASH_ID = 'compare-overlap-dash';
      if (map.getLayer(COMPARE_DASH_ID)) {
        map.removeLayer(COMPARE_DASH_ID);
      }
      if (theSelected && theCompare && theCompare.code !== theSelected.code) {
        const compareSourceId = `route-src-${theCompare.code}`;
        const compareColor = theCompare.color || getRouteColor(theCompare.code);
        if (map.getSource(compareSourceId)) {
          // Ensure selected route sits above solid compare route, then dash compare on top
          const selCasing = `route-casing-${theSelected.code}`;
          const selLine = `route-line-${theSelected.code}`;
          if (map.getLayer(selCasing)) map.moveLayer(selCasing);
          if (map.getLayer(selLine)) map.moveLayer(selLine);

          map.addLayer({
            id: COMPARE_DASH_ID,
            type: 'line',
            source: compareSourceId,
            layout: {
              'line-cap': 'butt',
              'line-join': 'round',
              visibility: 'visible',
            },
            paint: {
              'line-color': compareColor,
              'line-width': LINE_WIDTH,
              'line-dasharray': [2.2, 2.2],
              'line-opacity': 1,
            },
          });
        }
      }

      // Subtle directional chevrons along the selected route line
      const ARROWS_ID = 'selected-route-arrows';
      if (map.getLayer(ARROWS_ID)) {
        map.removeLayer(ARROWS_ID);
      }
      if (theSelected && !theCompare) {
        const selSourceId = `route-src-${theSelected.code}`;
        const selColor = theSelected.color || getRouteColor(theSelected.code);
        if (map.getSource(selSourceId)) {
          try {
            map.addLayer({
              id: ARROWS_ID,
              type: 'symbol',
              source: selSourceId,
              layout: {
                'symbol-placement': 'line',
                'symbol-spacing': 110,
                'text-font': ['Noto Sans Regular'],
                'text-field': '>',
                'text-size': 14,
                'text-keep-upright': false,
                'text-allow-overlap': true,
                'text-ignore-placement': true,
              },
              paint: {
                'text-color': '#ffffff',
                'text-halo-color': selColor,
                'text-halo-width': 1.2,
              },
            });
          } catch {
            // Never let arrow symbol layer interfere with route lines
          }
        }
      }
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
      if (!styleReadyRef.current) return;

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
      styleReadyRef.current = true;
      renderRouteLayers(
        map,
        routesRef.current,
        selectedRouteRef.current,
        compareRouteRef.current,
        showAllRoutesRef.current
      );
    });

    map.on('style.load', () => {
      styleReadyRef.current = true;
      setStyleVersion((v) => v + 1);
    });

    const updateResetVisibility = () => {
      const center = map.getCenter();
      const distFromIligan = haversineDistanceMeters(
        [center.lng, center.lat],
        APP_CONFIG.defaultCenter
      );
      const isRotated = Math.abs(map.getBearing()) > 2;
      setShowResetView(isRotated || distFromIligan > 2500);
    };
    map.on('moveend', updateResetVisibility);
    map.on('rotate', updateResetVisibility);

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

      // Otherwise open "What passes here?" transfer explorer
      setActiveTransferSpot(null);
      setSelectedLandmark(null);
      const nearby = findNearbyRoutes(clicked, routesRef.current, NEARBY_RADIUS_M);
      setInspectCoord(clicked);
      setInspectMatches(nearby);
      onMapCardOpenRef.current?.();
    });

    mapRef.current = map;

    return () => {
      styleReadyRef.current = false;
      map.remove();
      mapRef.current = null;
    };
  }, [renderRouteLayers]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (styleReadyRef.current) {
      renderRouteLayers(
        map,
        routes,
        selectedRoute,
        compareRoute,
        tripResult ? false : showAllRoutes,
        tripResult ? null : hoveredRoute
      );
    } else {
      map.once('style.load', () =>
        renderRouteLayers(
          map,
          routes,
          selectedRoute,
          compareRoute,
          tripResult ? false : showAllRoutes,
          tripResult ? null : hoveredRoute
        )
      );
    }

    if (selectedRoute && selectedRoute.coordinates.length > 0) {
      const bounds = new LngLatBounds();
      const extendRoute = (r: Route) => {
        const segs =
          r.displaySegments && r.displaySegments.length > 0
            ? r.displaySegments
            : [r.coordinates];
        segs.forEach((seg) =>
          seg.forEach((coord) => bounds.extend(coord as [number, number]))
        );
      };
      extendRoute(selectedRoute);
      if (compareRoute && compareRoute.coordinates.length > 0) {
        extendRoute(compareRoute);
      }
      const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 768;
      map.fitBounds(bounds, {
        padding: isDesktop
          ? { top: 80, bottom: 80, left: 420, right: 80 }
          : { top: 80, bottom: 300, left: 40, right: 40 },
        duration: 800,
        maxZoom: 15.5,
      });
    }
  }, [routes, selectedRoute, compareRoute, hoveredRoute, showAllRoutes, tripResult, styleVersion, renderRouteLayers]);

  // Trip layers: ride highlight + dashed walk lines
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (styleReadyRef.current) {
      renderTripLayers(map, tripResult, originPin, destinationPin);
    } else {
      map.once('style.load', () => renderTripLayers(map, tripResult, originPin, destinationPin));
    }
  }, [tripResult, originPin, destinationPin, styleVersion, renderTripLayers]);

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

  // Toggleable & clickable Iligan landmark pins (filtered by category when selected)
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    landmarkMarkersRef.current.forEach((m) => m.remove());
    landmarkMarkersRef.current = [];

    if (!showLandmarks && !activeCategory) return;

    const visibleLandmarks = activeCategory
      ? ILIGAN_LANDMARKS.filter((lm) => lm.category === activeCategory)
      : ILIGAN_LANDMARKS;

    const categoryDotClass: Record<LandmarkCategory, string> = {
      mall: 'bg-orange-500',
      school: 'bg-sky-600',
      hospital: 'bg-rose-500',
      civic: 'bg-indigo-500',
    };

    const isDark = styleMode === 'dark';
    for (const lm of visibleLandmarks) {
      const el = document.createElement('button');
      el.type = 'button';
      el.className =
        'flex items-center gap-1 cursor-pointer select-none group focus:outline-none';
      el.setAttribute('aria-label', `${lm.name} (${lm.area})`);

      const dot = document.createElement('span');
      dot.className = `w-2.5 h-2.5 rounded-full ${categoryDotClass[lm.category]} border-[1.5px] border-white shadow-sm shrink-0 group-hover:scale-125 transition-transform`;

      const label = document.createElement('span');
      label.className = `text-[10px] font-semibold px-1.5 py-0.5 rounded-full whitespace-nowrap shadow-sm border transition-colors ${
        isDark
          ? 'bg-zinc-900/88 text-zinc-100 border-white/15 group-hover:bg-zinc-800'
          : 'bg-white/90 text-zinc-800 border-black/[0.08] group-hover:bg-white'
      }`;
      label.textContent = lm.name.replace(' (Tibanga Campus)', '');

      el.appendChild(dot);
      el.appendChild(label);

      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        setInspectMatches(null);
        setInspectCoord(null);
        setActiveTransferSpot(null);
        setSelectedLandmark(lm);
        onMapCardOpenRef.current?.();
      });

      landmarkMarkersRef.current.push(
        new maplibregl.Marker({ element: el, anchor: 'left' })
          .setLngLat(lm.coordinates)
          .addTo(map)
      );
    }

    if (activeCategory && visibleLandmarks.length > 0) {
      const bounds = new LngLatBounds();
      visibleLandmarks.forEach((lm) => bounds.extend(lm.coordinates));
      const isDesktop = typeof window !== 'undefined' && window.innerWidth >= 768;
      map.fitBounds(bounds, {
        padding: isDesktop
          ? { top: 110, bottom: 100, left: 430, right: 100 }
          : { top: 110, bottom: 320, left: 60, right: 60 },
        duration: 600,
        maxZoom: 15,
      });
    }
  }, [showLandmarks, activeCategory, styleMode]);

  // "Where Can I Transfer?" markers along the selected route
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    transferMarkersRef.current.forEach((m) => m.remove());
    transferMarkersRef.current = [];
    setActiveTransferSpot(null);

    if (!selectedRoute || !showTransferSpots || tripResult) return;

    const graph = precomputeTransferGraph(routes, TRANSFER_WALK_M);
    const edges = graph.adjacency.get(selectedRoute.code) ?? [];
    if (edges.length === 0) return;

    const routeByCode = new Map<string, Route>();
    for (const r of routes) routeByCode.set(r.code, r);

    // Cluster nearby transfer nodes within 120 m so shared corridors stay clean
    interface Cluster {
      coord: LngLat;
      connections: Map<string, { route: Route; walkMeters: number }>;
    }
    const clusters: Cluster[] = [];

    for (const edge of edges) {
      const targetRoute = routeByCode.get(edge.toRoute);
      if (!targetRoute || targetRoute.code === selectedRoute.code) continue;

      let cluster = clusters.find(
        (c) => haversineDistanceMeters(c.coord, edge.fromPoint) <= 120
      );
      if (!cluster) {
        cluster = { coord: edge.fromPoint, connections: new Map() };
        clusters.push(cluster);
      }
      const existing = cluster.connections.get(targetRoute.code);
      if (!existing || edge.walkMeters < existing.walkMeters) {
        cluster.connections.set(targetRoute.code, {
          route: targetRoute,
          walkMeters: edge.walkMeters,
        });
      }
    }

    for (const cluster of clusters) {
      const connList = Array.from(cluster.connections.values()).sort(
        (a, b) => a.walkMeters - b.walkMeters
      );
      const el = document.createElement('button');
      el.type = 'button';
      el.title = `Transfer to ${connList.map((c) => c.route.code).join(', ')}`;
      el.setAttribute(
        'aria-label',
        `Transfer spot to ${connList.map((c) => c.route.code).join(', ')}`
      );
      el.className =
        'w-5 h-5 rounded-full bg-white border-2 border-[#007AFF] shadow-[0_2px_8px_rgba(0,122,255,0.4)] flex items-center justify-center text-[9px] font-bold text-[#007AFF] hover:scale-110 transition-transform cursor-pointer';
      el.textContent = connList.length > 1 ? String(connList.length) : '⇄';

      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        setInspectMatches(null);
        setInspectCoord(null);
        setActiveTransferSpot({
          coord: cluster.coord,
          connections: connList,
        });
        onMapCardOpenRef.current?.();
      });

      transferMarkersRef.current.push(
        new maplibregl.Marker({ element: el })
          .setLngLat(cluster.coord)
          .addTo(map)
      );
    }
  }, [selectedRoute, routes, showTransferSpots, tripResult]);

  // Dismiss temporary map popups on mobile when user expands the bottom sheet
  useEffect(() => {
    if (
      typeof window !== 'undefined' &&
      window.innerWidth < 768 &&
      mobileSheetSnap !== 'peek'
    ) {
      setInspectMatches(null);
      setInspectCoord(null);
      setSelectedLandmark(null);
      setActiveTransferSpot(null);
    }
  }, [mobileSheetSnap]);

  // "What passes here?" marker pin
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    inspectMarkerRef.current?.remove();
    inspectMarkerRef.current = null;

    if (!inspectCoord) return;

    const el = document.createElement('div');
    el.className =
      'w-4 h-4 rounded-full bg-zinc-800 border-2 border-white shadow-md ring-4 ring-zinc-800/20';
    inspectMarkerRef.current = new maplibregl.Marker({ element: el })
      .setLngLat(inspectCoord)
      .addTo(map);
  }, [inspectCoord]);

  const switchMapStyle = useCallback(
    (nextMode: 'light' | 'muted' | 'dark') => {
      const map = mapRef.current;
      if (!map || nextMode === styleMode) return;
      setStyleMode(nextMode);
      onStyleModeChange?.(nextMode);
      styleReadyRef.current = false;
      // diff: false ensures MapLibre always fires 'style.load' instead of silently
      // diffing away dynamic route layers when two styles share the same tile source.
      map.setStyle(STYLE_URLS[nextMode], { diff: false });
      map.once('style.load', () => {
        styleReadyRef.current = true;
        renderRouteLayers(
          map,
          routesRef.current,
          selectedRouteRef.current,
          compareRouteRef.current,
          showAllRoutesRef.current
        );
      });
    },
    [styleMode, onStyleModeChange, renderRouteLayers]
  );

  const handleResetView = useCallback(() => {
    mapRef.current?.flyTo({
      center: APP_CONFIG.defaultCenter,
      zoom: APP_CONFIG.defaultZoom,
      bearing: 0,
      pitch: 0,
      duration: 650,
    });
  }, []);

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
          <div className="inline-flex items-center gap-1.5 bg-accent text-white text-xs font-semibold px-3.5 py-2 rounded-full shadow-[0_8px_24px_rgba(0,122,255,0.38)] ring-1 ring-inset ring-white/25 animate-bounce">
            <MapPin className="w-3.5 h-3.5" aria-hidden />
            <span>
              Tap map to set {awaitingPin === 'origin' ? 'starting point' : 'destination'}
            </span>
          </div>
        </div>
      )}

      {/* Top-left: Single clean row of Landmark Category Pills (Desktop) + compact Mobile pills */}
      <div
        className={`absolute top-4 left-4 z-10 flex flex-col items-start gap-2 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] max-w-[calc(100vw-80px)] ${
          isPanelCollapsed ? 'md:left-[112px]' : 'md:left-[408px]'
        } ${hideTopChipsOnMobile ? 'hidden md:flex' : ''}`}
      >
        {/* Mobile-only compact top row (Weather + Fares disclaimer) */}
        <div className="flex md:hidden items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setShowFareNotice((v) => !v)}
            aria-expanded={showFareNotice}
            aria-label="Fare disclaimer"
            className="glass-pill flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium text-transit-text transition-all active:scale-95"
          >
            <Info className="w-3.5 h-3.5 text-transit-secondary" aria-hidden />
            Fares are estimates
          </button>

          <WeatherChip onWeatherChange={onWeatherChange} />
        </div>

        {/* Single sleek horizontal row of Quick Category Pills + Saved Home Shortcut */}
        <div className="hidden sm:flex items-center gap-1.5 flex-wrap">
          {hasSavedHome && onTakeMeHome && (
            <button
              type="button"
              onClick={onTakeMeHome}
              title="Find jeepney home using your saved Home place"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold bg-emerald-600 text-white border border-emerald-500/80 shadow-[0_4px_14px_rgba(5,150,105,0.28)] hover:bg-emerald-500 transition-all active:scale-95"
            >
              <Home className="w-3.5 h-3.5" aria-hidden />
              Home
            </button>
          )}
          {([
            { cat: 'mall', label: 'Malls', Icon: ShoppingBag, iconColor: 'text-orange-500', activeBg: 'bg-orange-500 text-white border-orange-500 shadow-[0_4px_14px_rgba(249,115,22,0.28)]' },
            { cat: 'school', label: 'Schools', Icon: GraduationCap, iconColor: 'text-sky-600', activeBg: 'bg-sky-600 text-white border-sky-600 shadow-[0_4px_14px_rgba(2,132,199,0.28)]' },
            { cat: 'hospital', label: 'Hospitals', Icon: HeartPulse, iconColor: 'text-rose-500', activeBg: 'bg-rose-500 text-white border-rose-500 shadow-[0_4px_14px_rgba(244,63,94,0.28)]' },
            { cat: 'civic', label: 'Civic', Icon: Landmark, iconColor: 'text-indigo-500', activeBg: 'bg-indigo-500 text-white border-indigo-500 shadow-[0_4px_14px_rgba(99,102,241,0.28)]' },
          ] as const).map(({ cat, label, Icon, iconColor, activeBg }) => {
            const isActive = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(isActive ? null : cat)}
                aria-pressed={isActive}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-all active:scale-95 ${
                  isActive
                    ? activeBg
                    : 'glass-pill text-transit-text hover:brightness-[1.02]'
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 ${isActive ? 'text-white' : iconColor}`}
                  aria-hidden
                />
                {label}
              </button>
            );
          })}
        </div>

        {/* Mobile Fare Notice popover */}
        {showFareNotice && (
          <div className="md:hidden popover-enter glass-panel max-w-xs p-3.5 rounded-card border text-xs space-y-2">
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
                type="button"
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

      {/* Desktop Bottom-Right: Apple Maps-style Weather + Fares Disclaimer above attribution */}
      <div className="hidden md:flex flex-col items-end gap-2 fixed bottom-9 right-4 z-10">
        {showFareNotice && (
          <div className="popover-enter glass-panel max-w-xs p-3.5 rounded-[14px] border text-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold text-transit-text">
                <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" aria-hidden />
                Placeholder rates — not official
              </div>
              <button
                type="button"
                onClick={() => setShowFareNotice(false)}
                aria-label="Close fare disclaimer"
                className="w-6 h-6 rounded-full flex items-center justify-center text-transit-secondary hover:bg-black/[0.06]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-transit-secondary leading-relaxed">
              Fare calculations use placeholder rates pending LTFRB
              verification. Numbers shown are estimates for demonstration only.
            </p>
            {onOpenAbout && (
              <button
                type="button"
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

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFareNotice((v) => !v)}
            aria-expanded={showFareNotice}
            aria-label="Fare disclaimer"
            className="glass-pill flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-medium text-transit-secondary hover:text-transit-text transition-all active:scale-95"
          >
            <Info className="w-3.5 h-3.5" aria-hidden />
            Fares are estimates
          </button>

          <WeatherChip onWeatherChange={onWeatherChange} />
        </div>
      </div>

      {/* Top-right: Layer options, Locate me, Zoom In / Out */}
      <div className="absolute top-4 right-4 z-10 flex flex-col gap-2.5 items-end">
        {/* Layers + Locate Me Pill */}
        <div className="glass-pill flex flex-col rounded-[13px] border overflow-hidden">
          <button
            type="button"
            onClick={() => setShowLayersMenu((v) => !v)}
            title="Map layers and options"
            aria-expanded={showLayersMenu}
            aria-label="Map layers and options"
            className={`w-10 h-10 flex items-center justify-center hover:bg-black/5 active:bg-black/10 transition-colors ${
              showLayersMenu ? 'bg-accent/10 text-accent' : 'text-transit-secondary'
            }`}
          >
            <Layers className="w-[18px] h-[18px]" aria-hidden />
          </button>
          <div className="h-px bg-transit-borderSubtle" />
          <button
            type="button"
            onClick={handleLocateMe}
            disabled={isLocating}
            title="Locate me"
            aria-label="Locate me"
            className={`w-10 h-10 flex items-center justify-center hover:bg-black/5 active:bg-black/10 transition-colors ${
              isLocating ? 'animate-pulse' : ''
            }`}
          >
            <Navigation
              className={`w-[18px] h-[18px] ${
                isLocating ? 'text-accent' : 'text-transit-secondary'
              }`}
              aria-hidden
            />
          </button>
        </div>

        {/* Zoom In / Out Pill */}
        <div className="glass-pill flex flex-col rounded-[13px] border overflow-hidden">
          <button
            type="button"
            onClick={handleZoomIn}
            title="Zoom in"
            aria-label="Zoom in"
            className="w-10 h-10 flex items-center justify-center hover:bg-black/5 active:bg-black/10 transition-colors text-transit-secondary"
          >
            <Plus className="w-[18px] h-[18px]" aria-hidden />
          </button>
          <div className="h-px bg-transit-borderSubtle" />
          <button
            type="button"
            onClick={handleZoomOut}
            title="Zoom out"
            aria-label="Zoom out"
            className="w-10 h-10 flex items-center justify-center hover:bg-black/5 active:bg-black/10 transition-colors text-transit-secondary"
          >
            <Minus className="w-[18px] h-[18px]" aria-hidden />
          </button>
        </div>

        {/* Reset North / Back to Iligan Center Pill (appears when panned away or rotated) */}
        {showResetView && (
          <button
            type="button"
            onClick={handleResetView}
            title="Reset map to Iligan City center"
            aria-label="Reset map to Iligan City center"
            className="popover-enter glass-pill w-10 h-10 rounded-[13px] border flex items-center justify-center text-accent hover:brightness-[1.03] active:scale-95 transition-all"
          >
            <Compass className="w-[18px] h-[18px]" aria-hidden />
          </button>
        )}

        {/* Layers Popover Menu (Visual Map Style Swatches + iOS Switches) */}
        {showLayersMenu && (
          <div className="popover-enter glass-panel w-64 p-3.5 rounded-[16px] border text-xs space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-transit-text text-[13px]">
                Map Style
              </span>
              <button
                type="button"
                onClick={() => setShowLayersMenu(false)}
                aria-label="Close map layers menu"
                className="w-6 h-6 rounded-full flex items-center justify-center text-transit-secondary hover:bg-black/[0.06]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {([
                {
                  mode: 'light',
                  label: 'Light',
                  land: '#F3F1EC',
                  water: '#B6DCF2',
                  park: '#D6EBBF',
                  road: '#F4C26B',
                  minor: '#FFFFFF',
                },
                {
                  mode: 'muted',
                  label: 'Muted',
                  land: '#EFEFEF',
                  water: '#D5E1E8',
                  park: '#DCE6D8',
                  road: '#D5CFC3',
                  minor: '#FAFAFA',
                },
                {
                  mode: 'dark',
                  label: 'Dark',
                  land: '#1F242D',
                  water: '#15273B',
                  park: '#213429',
                  road: '#9C7B41',
                  minor: '#303846',
                },
              ] as const).map(({ mode, label, land, water, park, road, minor }) => {
                const selected = styleMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => switchMapStyle(mode)}
                    aria-pressed={selected}
                    className="flex flex-col items-center gap-1.5 group"
                  >
                    <div
                      className={`w-full h-11 rounded-[10px] overflow-hidden border transition-all ${
                        selected
                          ? 'ring-2 ring-accent ring-offset-1 ring-offset-transparent border-accent'
                          : 'border-black/[0.12] opacity-85 group-hover:opacity-100'
                      }`}
                    >
                      <svg
                        viewBox="0 0 64 44"
                        className="w-full h-full block"
                        aria-hidden
                      >
                        <rect width="64" height="44" fill={land} />
                        <path d="M0 0 H18 Q22 18 14 44 H0 Z" fill={water} />
                        <rect x="38" y="6" width="18" height="12" rx="3" fill={park} />
                        <path d="M18 14 H64 M26 26 H64 M34 0 V44" stroke={minor} strokeWidth="2.2" />
                        <path d="M22 0 Q30 22 28 44" stroke={road} strokeWidth="3.2" fill="none" />
                      </svg>
                    </div>
                    <span
                      className={`text-[11px] font-semibold transition-colors ${
                        selected ? 'text-accent' : 'text-transit-secondary'
                      }`}
                    >
                      {label}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="h-px bg-transit-borderSubtle" />

            <div className="space-y-2.5">
              {([
                {
                  label: 'Show landmarks',
                  checked: showLandmarks,
                  onToggle: () => setShowLandmarks((v) => !v),
                },
                {
                  label: 'Show transfer spots',
                  checked: showTransferSpots,
                  onToggle: () => setShowTransferSpots((v) => !v),
                },
                {
                  label: 'Show all routes',
                  checked: showAllRoutes,
                  onToggle: () => setShowAllRoutes((v) => !v),
                },
              ] as const).map(({ label, checked, onToggle }) => (
                <button
                  key={label}
                  type="button"
                  role="switch"
                  aria-checked={checked}
                  onClick={onToggle}
                  className="w-full flex items-center justify-between gap-2 text-left py-0.5 group"
                >
                  <span className="font-medium text-transit-text group-hover:text-accent transition-colors">
                    {label}
                  </span>
                  <span
                    aria-hidden
                    className={`relative inline-flex h-[22px] w-[38px] shrink-0 items-center rounded-full transition-colors duration-200 ${
                      checked ? 'bg-accent' : 'bg-black/[0.16]'
                    }`}
                  >
                    <span
                      className={`switch-thumb inline-block h-[18px] w-[18px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.28)] transition-transform duration-200 ${
                        checked ? 'translate-x-[18px]' : 'translate-x-[2px]'
                      }`}
                    />
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {locationError && (
          <div className="popover-enter max-w-[220px] p-2.5 rounded-control bg-red-50 text-red-800 border border-red-200 text-xs shadow-float">
            {locationError}
          </div>
        )}
      </div>

      {/* Clicked Landmark Quick-Route Card */}
      {selectedLandmark && !awaitingPin && (() => {
        const nearbyToLandmark = findNearbyRoutes(
          selectedLandmark.coordinates,
          routes,
          NEARBY_RADIUS_M
        );
        return (
          <div
            className={`popover-enter glass-panel fixed bottom-[134px] md:bottom-6 left-4 right-4 md:right-auto z-30 md:z-20 md:w-[340px] rounded-[16px] border p-3.5 text-xs space-y-2.5 transition-all duration-200 ${
              isPanelCollapsed ? 'md:left-4' : 'md:left-[408px]'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-semibold text-transit-text text-sm leading-tight">
                  {selectedLandmark.name}
                </h3>
                <p className="text-[11px] text-transit-secondary">
                  {selectedLandmark.area}, Iligan City
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLandmark(null)}
                aria-label="Close landmark card"
                className="w-8 h-8 rounded-full flex items-center justify-center text-transit-secondary hover:bg-black/[0.06] -mt-1 -mr-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {onRouteToLandmark && (
              <button
                type="button"
                onClick={() => {
                  onRouteToLandmark(selectedLandmark);
                  setSelectedLandmark(null);
                }}
                className="w-full min-h-[38px] rounded-[10px] bg-accent text-white font-semibold flex items-center justify-center gap-1.5 hover:bg-accent-hover transition-colors shadow-subtle active:scale-[0.98]"
              >
                <CornerUpRight className="w-3.5 h-3.5" />
                Set as destination
              </button>
            )}

            {nearbyToLandmark.length > 0 ? (
              <div className="space-y-1">
                <span className="text-[11px] font-medium text-transit-secondary">
                  Jeepneys passing nearby ({nearbyToLandmark.length})
                </span>
                <div className="glass-card rounded-[12px] border divide-y divide-black/[0.06] max-h-36 overflow-y-auto apple-scrollbar">
                  {nearbyToLandmark.map((m) => (
                    <button
                      key={m.route.code}
                      type="button"
                      onClick={() => {
                        onSelectRoute(m.route);
                        setSelectedLandmark(null);
                      }}
                      className="w-full px-3 py-2 flex items-center justify-between gap-2 hover:bg-black/[0.03] text-left transition-colors"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Badge
                          code={m.route.code}
                          color={m.route.color}
                          size="sm"
                        />
                        <span className="font-medium text-transit-text truncate">
                          {m.route.name}
                        </span>
                      </div>
                      <span className="text-[11px] text-accent font-mono tabular-nums shrink-0">
                        {m.distanceMeters} m
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <p className="text-transit-secondary">
                No mapped jeepney route passes within {NEARBY_RADIUS_M} m yet.
              </p>
            )}
          </div>
        );
      })()}

      {/* "Where Can I Transfer?" Popover Card */}
      {activeTransferSpot && selectedRoute && !awaitingPin && (
        <div
          className={`popover-enter glass-panel fixed bottom-[134px] md:bottom-6 left-4 right-4 md:right-auto z-30 md:z-20 md:w-[340px] rounded-[16px] border p-3.5 text-xs space-y-2.5 transition-all duration-200 ${
            isPanelCollapsed ? 'md:left-4' : 'md:left-[408px]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-semibold text-transit-text text-sm leading-tight">
                Transfer from {selectedRoute.code}
              </h3>
              <p className="text-[11px] text-transit-secondary font-mono tabular-nums">
                {activeTransferSpot.coord[1].toFixed(4)},{' '}
                {activeTransferSpot.coord[0].toFixed(4)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTransferSpot(null)}
              aria-label="Close transfer spot card"
              className="w-8 h-8 rounded-full flex items-center justify-center text-transit-secondary hover:bg-black/[0.06]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="glass-card rounded-[12px] border divide-y divide-black/[0.06] max-h-44 overflow-y-auto apple-scrollbar">
            {activeTransferSpot.connections.map((conn) => (
              <button
                key={conn.route.code}
                type="button"
                onClick={() => {
                  onSelectRoute(conn.route);
                  setActiveTransferSpot(null);
                }}
                className="w-full px-3 py-2 flex items-center justify-between gap-2 hover:bg-black/[0.03] text-left transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Badge
                    code={conn.route.code}
                    color={conn.route.color}
                    size="sm"
                  />
                  <span className="font-medium text-transit-text truncate">
                    {conn.route.name}
                  </span>
                </div>
                <span className="text-[11px] text-accent font-mono tabular-nums shrink-0">
                  ~{conn.walkMeters} m walk
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Tap-on-Map "What Passes Here?" Transfer Explorer Card */}
      {inspectMatches !== null && inspectCoord && !awaitingPin && (
        <div
          className={`popover-enter glass-panel fixed bottom-[134px] md:bottom-6 left-4 right-4 md:right-auto z-30 md:z-20 md:w-[340px] rounded-[16px] border p-3.5 text-xs space-y-2.5 transition-all duration-200 ${
            isPanelCollapsed ? 'md:left-4' : 'md:left-[408px]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-semibold text-transit-text text-sm leading-tight">
                What passes here?
              </h3>
              <p className="text-[11px] text-transit-secondary font-mono tabular-nums">
                Within {NEARBY_RADIUS_M} m · {inspectCoord[1].toFixed(4)},{' '}
                {inspectCoord[0].toFixed(4)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setInspectMatches(null);
                setInspectCoord(null);
              }}
              aria-label="Close nearby routes card"
              className="w-8 h-8 rounded-full flex items-center justify-center text-transit-secondary hover:bg-black/[0.06]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {inspectMatches.length === 0 ? (
            <p className="text-transit-secondary py-1">
              No mapped jeepney route passes within {NEARBY_RADIUS_M} m of this spot.
            </p>
          ) : (
            <div className="glass-card rounded-[12px] border divide-y divide-black/[0.06] max-h-44 overflow-y-auto apple-scrollbar">
              {inspectMatches.map((m) => (
                <button
                  key={m.route.code}
                  type="button"
                  onClick={() => {
                    onSelectRoute(m.route);
                    setInspectMatches(null);
                    setInspectCoord(null);
                  }}
                  className="w-full px-3 py-2 flex items-center justify-between gap-2 hover:bg-black/[0.03] text-left transition-colors"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Badge
                      code={m.route.code}
                      color={m.route.color}
                      size="sm"
                    />
                    <span className="font-medium text-transit-text truncate">
                      {m.route.name}
                    </span>
                  </div>
                  <span className="text-[11px] text-accent font-mono tabular-nums shrink-0">
                    {m.distanceMeters} m
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

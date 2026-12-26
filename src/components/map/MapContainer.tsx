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

  useEffect(() => { routesRef.current = routes; }, [routes]);
  useEffect(() => { selectedRouteRef.current = selectedRoute; }, [selectedRoute]);
  useEffect(() => { compareRouteRef.current = compareRoute; }, [compareRoute]);
  useEffect(() => { showAllRoutesRef.current = showAllRoutes; }, [showAllRoutes]);
  useEffect(() => { awaitingPinRef.current = awaitingPin; }, [awaitingPin]);
  useEffect(() => { onMapPinDropRef.current = onMapPinDrop; }, [onMapPinDrop]);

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
      });

      transferMarkersRef.current.push(
        new maplibregl.Marker({ element: el })
          .setLngLat(cluster.coord)
          .addTo(map)
      );
    }
  }, [selectedRoute, routes, showTransferSpots, tripResult]);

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
          <div className="bg-blue-600 text-white text-xs font-semibold px-3 py-1.5 rounded-full shadow-lg animate-bounce">
            👆 Tap to set {awaitingPin === 'origin' ? 'starting point' : 'destination'}
          </div>
        </div>
      )}

      {/* Top-left: "Fares are estimates", Live Iligan Weather, and Quick Landmark Category Pills */}
      <div
        className={`absolute top-4 left-4 z-10 flex flex-col items-start gap-2 transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] max-w-[calc(100vw-80px)] ${
          isPanelCollapsed ? 'md:left-[112px]' : 'md:left-[408px]'
        } ${hideTopChipsOnMobile ? 'hidden md:flex' : ''}`}
      >
        <div className="flex items-center gap-2 flex-wrap">
          <button
            onClick={() => setShowFareNotice((v) => !v)}
            aria-expanded={showFareNotice}
            aria-label="Fare disclaimer"
            className="glass-panel flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/72 backdrop-blur-2xl backdrop-saturate-[180%] shadow-[0_6px_20px_rgba(0,0,0,0.1)] border border-black/[0.12] ring-1 ring-inset ring-white/75 text-xs font-medium text-transit-text hover:bg-white/90 transition-colors active:scale-95"
          >
            <Info className="w-3.5 h-3.5 text-transit-secondary" aria-hidden />
            Fares are estimates
          </button>

          <WeatherChip onWeatherChange={onWeatherChange} />
        </div>

        {/* Quick Landmark Category Filter Pills + Saved Home Shortcut */}
        <div className="hidden sm:flex items-center gap-1.5 flex-wrap">
          {hasSavedHome && onTakeMeHome && (
            <button
              type="button"
              onClick={onTakeMeHome}
              title="Find jeepney home using your saved Home place"
              className="glass-panel inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-600/90 text-white border border-emerald-500 shadow-[0_4px_14px_rgba(5,150,105,0.28)] hover:bg-emerald-600 transition-all active:scale-95"
            >
              <Home className="w-3 h-3" aria-hidden />
              Home
            </button>
          )}
          {([
            { cat: 'mall', label: 'Malls', Icon: ShoppingBag, activeBg: 'bg-orange-500 text-white border-orange-500' },
            { cat: 'school', label: 'Schools', Icon: GraduationCap, activeBg: 'bg-sky-600 text-white border-sky-600' },
            { cat: 'hospital', label: 'Hospitals', Icon: HeartPulse, activeBg: 'bg-rose-500 text-white border-rose-500' },
            { cat: 'civic', label: 'Civic', Icon: Landmark, activeBg: 'bg-indigo-500 text-white border-indigo-500' },
          ] as const).map(({ cat, label, Icon, activeBg }) => {
            const isActive = activeCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(isActive ? null : cat)}
                aria-pressed={isActive}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold backdrop-blur-2xl backdrop-saturate-[180%] border shadow-[0_4px_14px_rgba(0,0,0,0.08)] transition-all active:scale-95 ${
                  isActive
                    ? activeBg
                    : 'bg-white/72 text-transit-text border-black/[0.1] ring-1 ring-inset ring-white/75 hover:bg-white/92'
                }`}
              >
                <Icon className="w-3 h-3" aria-hidden />
                {label}
              </button>
            );
          })}
        </div>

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
        <div className="glass-panel flex flex-col bg-white/72 backdrop-blur-2xl backdrop-saturate-[180%] rounded-[12px] shadow-[0_10px_28px_rgba(0,0,0,0.12),0_2px_6px_rgba(0,0,0,0.06)] border border-black/[0.12] ring-1 ring-inset ring-white/75 overflow-hidden">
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
        <div className="glass-panel flex flex-col bg-white/72 backdrop-blur-2xl backdrop-saturate-[180%] rounded-[12px] shadow-[0_10px_28px_rgba(0,0,0,0.12),0_2px_6px_rgba(0,0,0,0.06)] border border-black/[0.12] ring-1 ring-inset ring-white/75 overflow-hidden">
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

        {/* Reset North / Back to Iligan Center Pill (appears when panned away or rotated) */}
        {showResetView && (
          <button
            type="button"
            onClick={handleResetView}
            title="Reset map to Iligan City center"
            aria-label="Reset map to Iligan City center"
            className="glass-panel w-11 h-11 rounded-[12px] bg-white/72 backdrop-blur-2xl backdrop-saturate-[180%] shadow-[0_10px_28px_rgba(0,0,0,0.12)] border border-black/[0.12] ring-1 ring-inset ring-white/75 flex items-center justify-center text-accent hover:bg-white/90 active:scale-95 transition-all"
          >
            <Compass className="w-5 h-5" aria-hidden />
          </button>
        )}

        {/* Layers Popover Menu */}
        {showLayersMenu && (
          <div className="glass-panel w-60 p-3.5 rounded-card bg-white/95 backdrop-blur-md shadow-float border border-black/[0.08] text-xs space-y-3">
            <div className="font-semibold text-transit-text">Map Style</div>
            <div className="grid grid-cols-3 gap-1.5">
              {([
                { mode: 'light', label: 'Light' },
                { mode: 'muted', label: 'Muted' },
                { mode: 'dark', label: 'Dark' },
              ] as const).map(({ mode, label }) => (
                <button
                  key={mode}
                  onClick={() => switchMapStyle(mode)}
                  className={`py-2 px-2 rounded-control border text-center font-medium transition-colors ${
                    styleMode === mode
                      ? 'bg-accent text-white border-accent'
                      : 'bg-white text-transit-text border-black/[0.08] hover:bg-black/[0.03]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="h-px bg-transit-borderSubtle" />

            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="font-medium text-transit-text">
                Show landmarks
              </span>
              <input
                type="checkbox"
                checked={showLandmarks}
                onChange={(e) => setShowLandmarks(e.target.checked)}
                className="w-4 h-4 accent-[#007AFF] rounded cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="font-medium text-transit-text">
                Show transfer spots
              </span>
              <input
                type="checkbox"
                checked={showTransferSpots}
                onChange={(e) => setShowTransferSpots(e.target.checked)}
                className="w-4 h-4 accent-[#007AFF] rounded cursor-pointer"
              />
            </label>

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

      {/* Clicked Landmark Quick-Route Card */}
      {selectedLandmark && !awaitingPin && (() => {
        const nearbyToLandmark = findNearbyRoutes(
          selectedLandmark.coordinates,
          routes,
          NEARBY_RADIUS_M
        );
        return (
          <div
            className={`fixed bottom-28 md:bottom-6 left-4 right-4 md:right-auto z-20 md:w-[340px] rounded-[16px] bg-white/88 backdrop-blur-2xl backdrop-saturate-[180%] border border-black/[0.12] ring-1 ring-inset ring-white/75 shadow-[0_12px_32px_rgba(0,0,0,0.16)] p-3.5 text-xs space-y-2.5 transition-all duration-200 ${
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
                className="w-full min-h-[38px] rounded-[10px] bg-accent text-white font-semibold flex items-center justify-center gap-1.5 hover:bg-accent-hover transition-colors shadow-subtle"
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
                <div className="rounded-[12px] bg-white/85 border border-black/[0.07] divide-y divide-black/[0.06] max-h-36 overflow-y-auto apple-scrollbar">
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
          className={`fixed bottom-28 md:bottom-6 left-4 right-4 md:right-auto z-20 md:w-[340px] rounded-[16px] bg-white/88 backdrop-blur-2xl backdrop-saturate-[180%] border border-black/[0.12] ring-1 ring-inset ring-white/75 shadow-[0_12px_32px_rgba(0,0,0,0.16)] p-3.5 text-xs space-y-2.5 transition-all duration-200 ${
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

          <div className="rounded-[12px] bg-white/85 border border-black/[0.07] divide-y divide-black/[0.06] max-h-44 overflow-y-auto apple-scrollbar">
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
          className={`fixed bottom-28 md:bottom-6 left-4 right-4 md:right-auto z-20 md:w-[340px] rounded-[16px] bg-white/88 backdrop-blur-2xl backdrop-saturate-[180%] border border-black/[0.12] ring-1 ring-inset ring-white/75 shadow-[0_12px_32px_rgba(0,0,0,0.16)] p-3.5 text-xs space-y-2.5 transition-all duration-200 ${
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
            <div className="rounded-[12px] bg-white/85 border border-black/[0.07] divide-y divide-black/[0.06] max-h-44 overflow-y-auto apple-scrollbar">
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

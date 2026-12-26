'use client';

import React, { useState, useCallback, useEffect } from 'react';
import { DirectoryRouteEntry, Route, LngLat } from '@/lib/types';
import { MapContainer } from '@/components/map/MapContainer';
import { DraggableSheet, SnapHeight } from '@/components/sheet/DraggableSheet';
import { RouteList } from '@/components/routes/RouteList';
import { RouteDetail } from '@/components/routes/RouteDetail';
import { AboutModal } from '@/components/about/AboutModal';
import { ReportIssueModal } from '@/components/about/ReportIssueModal';
import { QuickTipsModal } from '@/components/about/QuickTipsModal';
import { FareTableModal } from '@/components/routes/FareTableModal';
import { CommuteStatsModal } from '@/components/search/CommuteStatsModal';
import { QrShareModal } from '@/components/ui/QrShareModal';
import type { WeatherInfo } from '@/components/map/WeatherChip';
import { getStrings, Language, loadLanguage, saveLanguage } from '@/lib/i18n';
import { LocalLandmark } from '@/lib/landmarks';
import { TripSearch } from '@/components/search/TripSearch';
import { SearchResults } from '@/components/search/SearchResults';
import { TripDetail } from '@/components/search/TripDetail';
import {
  findTrips,
  precomputeTransferGraph,
  TripResult,
  SearchStatus,
  PassengerType,
  TripSortMode,
  ORIGIN_DEST_WALK_M,
} from '@/lib/find-rides';
import {
  loadFavoriteRouteCodes,
  toggleFavoriteRouteCode,
  loadSavedPlaces,
  savePlace,
  removeSavedPlace,
  loadRecentTrips,
  addRecentTrip,
  clearRecentTrips,
  SavedPlace,
  SavedPlaceSlot,
  RecentTrip,
} from '@/lib/storage';

type AppTab = 'routes' | 'trip';

interface AppShellProps {
  initialRoutes: Route[];
  initialDirectory?: DirectoryRouteEntry[];
  initialSelectedCode?: string;
  initialTripOrigin?: LngLat | null;
  initialTripDestination?: LngLat | null;
}

export function AppShell({
  initialRoutes,
  initialDirectory = [],
  initialSelectedCode,
  initialTripOrigin,
  initialTripDestination,
}: AppShellProps) {
  const initialSelected = initialSelectedCode
    ? initialRoutes.find(
        (r) => r.code.toLowerCase() === initialSelectedCode.toLowerCase()
      ) ?? null
    : null;

  // ── Tab ──────────────────────────────────────────────────────────────
  const [activeTab, setActiveTab] = useState<AppTab>(
    initialTripOrigin || initialTripDestination ? 'trip' : 'routes'
  );

  // ── Route-browse state ────────────────────────────────────────────────
  const [selectedRoute, setSelectedRoute] = useState<Route | null>(initialSelected);
  const [compareRoute, setCompareRoute] = useState<Route | null>(null);
  const [hoveredRoute, setHoveredRoute] = useState<Route | null>(null);
  const [snap, setSnap] = useState<SnapHeight>('half');
  const [isPanelCollapsed, setIsPanelCollapsed] = useState(false);
  const [isAboutOpen, setIsAboutOpen] = useState(false);
  const [isFareTableOpen, setIsFareTableOpen] = useState(false);
  const [isReportOpen, setIsReportOpen] = useState(false);
  const [reportRouteCode, setReportRouteCode] = useState<string | null>(null);
  const [isStatsOpen, setIsStatsOpen] = useState(false);
  const [isTipsOpen, setIsTipsOpen] = useState(false);
  const [qrModal, setQrModal] = useState<{ title: string; url: string } | null>(null);
  const [mapStyleMode, setMapStyleMode] = useState<'light' | 'muted' | 'dark'>('light');
  const [weatherInfo, setWeatherInfo] = useState<WeatherInfo | null>(null);
  const [lang, setLang] = useState<Language>('en');
  const strings = getStrings(lang);

  // ── Trip-search state ─────────────────────────────────────────────────
  const [originPin, setOriginPin] = useState<LngLat | null>(initialTripOrigin ?? null);
  const [destinationPin, setDestinationPin] = useState<LngLat | null>(initialTripDestination ?? null);
  const [originLabel, setOriginLabel] = useState<string | null>(null);
  const [destinationLabel, setDestinationLabel] = useState<string | null>(null);
  const [passengerType, setPassengerType] = useState<PassengerType>('regular');
  const [maxWalkMeters, setMaxWalkMeters] = useState<number>(ORIGIN_DEST_WALK_M);
  const [sortBy, setSortBy] = useState<TripSortMode>('transfers');
  const [awaitingPin, setAwaitingPin] = useState<'origin' | 'destination' | null>(null);

  const [tripStatus, setTripStatus] = useState<SearchStatus>('ok');
  const [tripResults, setTripResults] = useState<TripResult[]>([]);
  const [tripSearched, setTripSearched] = useState(false);
  const [isSearching, setIsSearching] = useState(false);
  const [selectedTripIndex, setSelectedTripIndex] = useState<number | null>(null);
  const [viewingTripDetail, setViewingTripDetail] = useState(false);

  // ── Persisted user preferences (localStorage) ─────────────────────────
  const [favoriteCodes, setFavoriteCodes] = useState<string[]>([]);
  const [savedPlaces, setSavedPlaces] = useState<SavedPlace[]>([]);
  const [recentTrips, setRecentTrips] = useState<RecentTrip[]>([]);

  useEffect(() => {
    setFavoriteCodes(loadFavoriteRouteCodes());
    setSavedPlaces(loadSavedPlaces());
    setRecentTrips(loadRecentTrips());
    setLang(loadLanguage());
  }, []);

  const handleToggleLang = useCallback(() => {
    setLang((prev) => {
      const next: Language = prev === 'en' ? 'ceb' : 'en';
      saveLanguage(next);
      return next;
    });
  }, []);

  const handleToggleFavorite = useCallback((code: string) => {
    setFavoriteCodes(toggleFavoriteRouteCode(code));
  }, []);

  const handleSavePlace = useCallback(
    (slot: SavedPlaceSlot, coord: LngLat, label: string) => {
      setSavedPlaces(savePlace({ slot, coordinates: coord, label }));
    },
    []
  );

  const handleRemoveSavedPlace = useCallback((slot: SavedPlaceSlot) => {
    setSavedPlaces(removeSavedPlace(slot));
  }, []);

  const handleClearRecentTrips = useCallback(() => {
    clearRecentTrips();
    setRecentTrips([]);
  }, []);

  const activeTripResult =
    selectedTripIndex !== null ? tripResults[selectedTripIndex] ?? null : null;

  // Precompute transfer nodes once when route data loads
  useEffect(() => {
    if (initialRoutes.length > 0) {
      precomputeTransferGraph(initialRoutes);
    }
  }, [initialRoutes]);

  // ── Route-browse handlers ─────────────────────────────────────────────
  const handleSelectRoute = useCallback((route: Route | null) => {
    setSelectedRoute(route);
    setCompareRoute(null);
    if (route) {
      setSnap('half');
      if (typeof window !== 'undefined') {
        window.history.pushState(null, '', `/routes/${route.code}`);
      }
    } else {
      if (typeof window !== 'undefined') {
        window.history.pushState(null, '', '/');
      }
    }
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const path = window.location.pathname;
      const match = path.match(/^\/routes\/([^/]+)$/i);
      if (match) {
        const code = decodeURIComponent(match[1]);
        const found =
          initialRoutes.find(
            (r) => r.code.toLowerCase() === code.toLowerCase()
          ) ?? null;
        setActiveTab('routes');
        setSelectedRoute(found);
      } else if (!path.startsWith('/trip')) {
        setSelectedRoute(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [initialRoutes]);

  // ── Keyboard shortcuts (/, Ctrl+K, M, Esc) ────────────────────────────
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsPanelCollapsed(false);
        setSelectedRoute(null);
        setCompareRoute(null);
        setTimeout(() => {
          const input = document.querySelector<HTMLInputElement>(
            '[data-search-input="true"]'
          );
          input?.focus();
        }, 50);
        return;
      }

      if (isTyping) return;

      if (e.key === '/') {
        e.preventDefault();
        setIsPanelCollapsed(false);
        const input = document.querySelector<HTMLInputElement>(
          '[data-search-input="true"]'
        );
        input?.focus();
      } else if (e.key.toLowerCase() === 'm') {
        setIsPanelCollapsed((v) => !v);
      } else if (e.key === 'Escape') {
        if (qrModal) setQrModal(null);
        else if (isTipsOpen) setIsTipsOpen(false);
        else if (isReportOpen) setIsReportOpen(false);
        else if (isStatsOpen) setIsStatsOpen(false);
        else if (isFareTableOpen) setIsFareTableOpen(false);
        else if (isAboutOpen) setIsAboutOpen(false);
        else if (compareRoute) setCompareRoute(null);
        else if (viewingTripDetail) setViewingTripDetail(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    qrModal,
    isTipsOpen,
    isReportOpen,
    isStatsOpen,
    isFareTableOpen,
    isAboutOpen,
    compareRoute,
    viewingTripDetail,
  ]);

  // ── Trip-search handlers ──────────────────────────────────────────────
  const runSearch = useCallback(
    (
      origin: LngLat,
      destination: LngLat,
      pax: PassengerType,
      saveToHistory?: { oLabel: string | null; dLabel: string | null }
    ) => {
      setTripSearched(true);
      setViewingTripDetail(false);
      setSnap('half');

      // Only show loading spinner if search takes > 300ms
      const spinnerTimer = setTimeout(() => setIsSearching(true), 300);

      setTimeout(() => {
        const res = findTrips(origin, destination, initialRoutes, {
          passengerType: pax,
          originDestWalkM: maxWalkMeters,
          transferWalkM: Math.max(400, maxWalkMeters),
          sortBy,
        });
        clearTimeout(spinnerTimer);
        setIsSearching(false);
        setTripStatus(res.status);
        setTripResults(res.trips);
        setSelectedTripIndex(res.trips.length > 0 ? 0 : null);

        if (saveToHistory) {
          const topTrip = res.trips[0];
          setRecentTrips(
            addRecentTrip(
              origin,
              saveToHistory.oLabel,
              destination,
              saveToHistory.dLabel,
              topTrip ? topTrip.legs.map((l) => l.routeCode) : undefined,
              topTrip ? topTrip.totalFare : null
            )
          );
        }

        if (typeof window !== 'undefined') {
          window.history.pushState(
            null,
            '',
            `/trip?from=${origin[0]},${origin[1]}&to=${destination[0]},${destination[1]}`
          );
        }
      }, 0);
    },
    [initialRoutes, maxWalkMeters, sortBy]
  );

  const handleSearch = useCallback(
    (origin: LngLat, destination: LngLat) => {
      runSearch(origin, destination, passengerType, {
        oLabel: originLabel,
        dLabel: destinationLabel,
      });
    },
    [runSearch, passengerType, originLabel, destinationLabel]
  );

  const handleSelectRecentTrip = useCallback(
    (trip: RecentTrip) => {
      setOriginPin(trip.origin);
      setOriginLabel(trip.originLabel);
      setDestinationPin(trip.destination);
      setDestinationLabel(trip.destinationLabel);
      runSearch(trip.origin, trip.destination, passengerType);
    },
    [runSearch, passengerType]
  );

  // Auto-run search if deep-linked to /trip?from=...&to=...
  useEffect(() => {
    if (initialTripOrigin && initialTripDestination && !tripSearched) {
      runSearch(initialTripOrigin, initialTripDestination, passengerType);
    }
  }, [initialTripOrigin, initialTripDestination, tripSearched, runSearch, passengerType]);

  const handleClearTrip = useCallback(() => {
    setOriginPin(null);
    setDestinationPin(null);
    setOriginLabel(null);
    setDestinationLabel(null);
    setTripResults([]);
    setTripStatus('ok');
    setTripSearched(false);
    setIsSearching(false);
    setSelectedTripIndex(null);
    setViewingTripDetail(false);
    setAwaitingPin(null);
    if (typeof window !== 'undefined') {
      window.history.pushState(null, '', '/');
    }
  }, []);

  const handleSwapOriginDest = useCallback(() => {
    setOriginPin(destinationPin);
    setDestinationPin(originPin);
    setOriginLabel(destinationLabel);
    setDestinationLabel(originLabel);
  }, [originPin, destinationPin, originLabel, destinationLabel]);

  const handleSetOrigin = useCallback((coord: LngLat, label: string | null) => {
    setOriginPin(coord);
    setOriginLabel(label);
    setAwaitingPin(null);
  }, []);

  const handleSetDestination = useCallback((coord: LngLat, label: string | null) => {
    setDestinationPin(coord);
    setDestinationLabel(label);
    setAwaitingPin(null);
  }, []);

  const handleMapPinDrop = useCallback(
    (coord: LngLat, field: 'origin' | 'destination') => {
      if (field === 'origin') {
        setOriginPin(coord);
        setOriginLabel(null);
        setAwaitingPin(null);
      } else {
        setDestinationPin(coord);
        setDestinationLabel(null);
        setAwaitingPin(null);
      }
    },
    []
  );

  const handleSelectTripResult = useCallback((index: number) => {
    setSelectedTripIndex(index);
    setViewingTripDetail(true);
  }, []);

  const handleRouteToLandmark = useCallback((landmark: LocalLandmark) => {
    setActiveTab('trip');
    setSelectedRoute(null);
    setCompareRoute(null);
    setDestinationPin(landmark.coordinates);
    setDestinationLabel(landmark.name);
    setTripSearched(false);
    setViewingTripDetail(false);
    setIsPanelCollapsed(false);
    setSnap('half');
  }, []);

  const handleOpenQr = useCallback((title: string) => {
    if (typeof window !== 'undefined') {
      setQrModal({ title, url: window.location.href });
    }
  }, []);

  const handleReturnTrip = useCallback(() => {
    if (!originPin || !destinationPin) return;
    const nextOrigin = destinationPin;
    const nextDest = originPin;
    const nextOriginLabel = destinationLabel;
    const nextDestLabel = originLabel;
    setOriginPin(nextOrigin);
    setDestinationPin(nextDest);
    setOriginLabel(nextOriginLabel);
    setDestinationLabel(nextDestLabel);
    runSearch(nextOrigin, nextDest, passengerType, {
      oLabel: nextOriginLabel,
      dLabel: nextDestLabel,
    });
  }, [
    originPin,
    destinationPin,
    originLabel,
    destinationLabel,
    passengerType,
    runSearch,
  ]);

  const savedHome = savedPlaces.find((p) => p.slot === 'home') ?? null;

  const handleTakeMeHome = useCallback(() => {
    if (!savedHome) return;
    setActiveTab('trip');
    setSelectedRoute(null);
    setCompareRoute(null);
    setDestinationPin(savedHome.coordinates);
    setDestinationLabel(savedHome.label);
    setIsPanelCollapsed(false);
    setSnap('half');

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const cur: LngLat = [pos.coords.longitude, pos.coords.latitude];
          setOriginPin(cur);
          setOriginLabel('My location');
          runSearch(cur, savedHome.coordinates, passengerType, {
            oLabel: 'My location',
            dLabel: savedHome.label,
          });
        },
        () => {
          // If GPS denied/unavailable, open Find jeepney with Home ready as destination
          setTripSearched(false);
          setViewingTripDetail(false);
        },
        { timeout: 6000, enableHighAccuracy: true }
      );
    } else {
      setTripSearched(false);
      setViewingTripDetail(false);
    }
  }, [savedHome, passengerType, runSearch]);

  // ── Render ────────────────────────────────────────────────────────────
  return (
    <main
      className={`relative w-screen h-screen overflow-hidden bg-canvas ${
        mapStyleMode === 'dark' ? 'dark-ui' : ''
      }`}
    >
      {/* Full-screen MapLibre Map */}
      <MapContainer
        routes={initialRoutes}
        selectedRoute={activeTab === 'routes' ? selectedRoute : null}
        compareRoute={activeTab === 'routes' ? compareRoute : null}
        hoveredRoute={activeTab === 'routes' && !selectedRoute ? hoveredRoute : null}
        onSelectRoute={handleSelectRoute}
        onOpenAbout={() => setIsAboutOpen(true)}
        awaitingPin={activeTab === 'trip' ? awaitingPin : null}
        onMapPinDrop={activeTab === 'trip' ? handleMapPinDrop : undefined}
        tripResult={activeTab === 'trip' ? activeTripResult : null}
        originPin={activeTab === 'trip' ? originPin : null}
        destinationPin={activeTab === 'trip' ? destinationPin : null}
        isPanelCollapsed={isPanelCollapsed}
        hideTopChipsOnMobile={snap === 'full'}
        mobileSheetSnap={snap}
        onMapCardOpen={() => setSnap('peek')}
        hasSavedHome={Boolean(savedHome)}
        onTakeMeHome={handleTakeMeHome}
        onRouteToLandmark={handleRouteToLandmark}
        onStyleModeChange={setMapStyleMode}
        onWeatherChange={setWeatherInfo}
      />

      {/* Floating Left Panel (Desktop) / Draggable Bottom Sheet (Mobile) */}
      <DraggableSheet
        snap={snap}
        onSnapChange={setSnap}
        isCollapsed={isPanelCollapsed}
        onToggleCollapse={() => setIsPanelCollapsed((v) => !v)}
        lang={lang}
        onToggleLang={handleToggleLang}
        onOpenTips={() => setIsTipsOpen(true)}
      >
        {/* iOS-style Segmented Control */}
        <div className="px-1 pt-1 pb-2">
          <div
            className="grid grid-cols-2 p-1 rounded-[11px] bg-black/[0.08] border border-black/[0.06]"
            role="tablist"
            aria-label="App mode"
          >
            <TabButton
              active={activeTab === 'routes'}
              onClick={() => {
                setActiveTab('routes');
                setAwaitingPin(null);
              }}
            >
              {strings.routesTab}
            </TabButton>
            <TabButton
              active={activeTab === 'trip'}
              onClick={() => {
                setActiveTab('trip');
                setSelectedRoute(null);
                setCompareRoute(null);
              }}
            >
              {strings.findTab}
            </TabButton>
          </div>
        </div>

        <div className="py-2">
          {activeTab === 'routes' ? (
            selectedRoute ? (
              <div key={`route-${selectedRoute.code}`} className="panel-enter">
                <RouteDetail
                  route={selectedRoute}
                  allRoutes={initialRoutes}
                  compareRoute={compareRoute}
                  onSelectCompareRoute={setCompareRoute}
                  isFavorite={favoriteCodes.includes(selectedRoute.code.toUpperCase())}
                  onToggleFavorite={() => handleToggleFavorite(selectedRoute.code)}
                  onReportIssue={() => {
                    setReportRouteCode(selectedRoute.code);
                    setIsReportOpen(true);
                  }}
                  onOpenQr={handleOpenQr}
                  onBack={() => handleSelectRoute(null)}
                />
              </div>
            ) : (
              <div key="route-list" className="panel-enter">
                <RouteList
                  routes={initialRoutes}
                  directory={initialDirectory}
                  selectedRoute={selectedRoute}
                  favoriteCodes={favoriteCodes}
                  onToggleFavorite={handleToggleFavorite}
                  onSelectRoute={handleSelectRoute}
                  onHoverRoute={setHoveredRoute}
                  onOpenAbout={() => setIsAboutOpen(true)}
                  onOpenFareTable={() => setIsFareTableOpen(true)}
                  fareTableLabel={strings.fareTable}
                  aboutLabel={strings.aboutData}
                  nearMeLabel={strings.nearMe}
                />
              </div>
            )
          ) : tripSearched ? (
            viewingTripDetail && activeTripResult ? (
              <div key={`trip-detail-${selectedTripIndex}`} className="panel-enter">
                <TripDetail
                  trip={activeTripResult}
                  originLabel={originLabel}
                  destinationLabel={destinationLabel}
                  lang={lang}
                  onOpenQr={handleOpenQr}
                  onReturnTrip={handleReturnTrip}
                  onBack={() => setViewingTripDetail(false)}
                />
              </div>
            ) : (
              <div key="trip-results" className="panel-enter">
                <SearchResults
                  status={tripStatus}
                  trips={tripResults}
                  isSearching={isSearching}
                  isRaining={Boolean(weatherInfo?.isRaining)}
                  weatherLabel={weatherInfo?.label ?? null}
                  selectedIndex={selectedTripIndex}
                  onSelect={handleSelectTripResult}
                  onClear={handleClearTrip}
                />
              </div>
            )
          ) : (
            <div key="trip-search" className="panel-enter">
              <TripSearch
                originPin={originPin}
                destinationPin={destinationPin}
                originLabel={originLabel}
                destinationLabel={destinationLabel}
                passengerType={passengerType}
                onChangePassengerType={setPassengerType}
                maxWalkMeters={maxWalkMeters}
                onChangeMaxWalkMeters={setMaxWalkMeters}
                sortBy={sortBy}
                onChangeSortBy={setSortBy}
                onSetOrigin={handleSetOrigin}
                onSetDestination={handleSetDestination}
                onSwap={handleSwapOriginDest}
                onSearch={handleSearch}
                onRequestOriginPin={() => setAwaitingPin('origin')}
                onRequestDestinationPin={() => setAwaitingPin('destination')}
                onClear={handleClearTrip}
                awaitingPin={awaitingPin}
                savedPlaces={savedPlaces}
                recentTrips={recentTrips}
                onSavePlace={handleSavePlace}
                onRemoveSavedPlace={handleRemoveSavedPlace}
                onSelectRecentTrip={handleSelectRecentTrip}
                onClearRecentTrips={handleClearRecentTrips}
                onOpenCommuteStats={() => setIsStatsOpen(true)}
              />
            </div>
          )}
        </div>
      </DraggableSheet>

      {/* About & Provenance Modal */}
      <AboutModal
        isOpen={isAboutOpen}
        onClose={() => setIsAboutOpen(false)}
        routeCount={initialRoutes.length}
        onOpenReport={() => {
          setReportRouteCode(selectedRoute?.code ?? null);
          setIsReportOpen(true);
        }}
      />

      {/* Offline Fare Table Modal */}
      <FareTableModal
        isOpen={isFareTableOpen}
        onClose={() => setIsFareTableOpen(false)}
        routes={initialRoutes}
        lang={lang}
      />

      {/* Report a Route / Fare Issue Modal */}
      <ReportIssueModal
        isOpen={isReportOpen}
        onClose={() => setIsReportOpen(false)}
        defaultRouteCode={reportRouteCode}
      />

      {/* Local Commute Stats Modal */}
      <CommuteStatsModal
        isOpen={isStatsOpen}
        onClose={() => setIsStatsOpen(false)}
        recentTrips={recentTrips}
      />

      {/* Offline QR Code Share Modal */}
      <QrShareModal
        isOpen={Boolean(qrModal)}
        onClose={() => setQrModal(null)}
        title={qrModal?.title ?? 'Share Jeeptify'}
        url={qrModal?.url ?? ''}
      />

      {/* Quick Tips & Keyboard Shortcuts Modal */}
      <QuickTipsModal
        isOpen={isTipsOpen}
        onClose={() => setIsTipsOpen(false)}
      />
    </main>
  );
}

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`min-h-[36px] py-1.5 text-xs font-semibold rounded-[8px] transition-all duration-150 ${
        active
          ? 'segment-active bg-white text-transit-text shadow-[0_2px_6px_rgba(0,0,0,0.12)]'
          : 'text-transit-secondary hover:text-transit-text'
      }`}
    >
      {children}
    </button>
  );
}

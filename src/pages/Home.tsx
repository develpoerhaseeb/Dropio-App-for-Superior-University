import { useEffect, useState, useMemo, useRef, useCallback } from 'react';
import type React from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  ArrowLeft,
  X,
  MapPin,
  Clock,
  Sparkles,
  ArrowUpDown,
  Navigation,
  ChevronDown,
  WifiOff,
  Calendar,
  AlertCircle,
} from 'lucide-react';
import { HomeHeader } from '../components/HomeHeader';
import { MapView } from '../components/MapView';
import { useAuth } from '../context/AuthContext';
import { useSidebar } from '../context/SidebarContext';
import { api } from '../api';
import { GEO } from '../config/geo';
import type { Place } from '../types';
import { Button } from '../components/Button';
import clsx from 'clsx';

type WhenFilter = 'now' | 'today' | 'tomorrow';

export const Home: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { isOpen: isSidebarOpen } = useSidebar();

  // Core Places State
  const [pickupPlace, setPickupPlace] = useState<Place | null>(null);
  const [dropoffPlace, setDropoffPlace] = useState<Place | null>(null);
  const [whenFilter, setWhenFilter] = useState<WhenFilter>('now');

  // User Location State
  const [userLocation, setUserLocation] = useState<{
    lat: number;
    lng: number;
    accuracy?: number;
  } | null>(null);
  const [isLocating, setIsLocating] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Permission Flow State
  const [showPermissionDialog, setShowPermissionDialog] = useState(false);
  const [showLocationOffBanner, setShowLocationOffBanner] = useState(false);

  // Search Overlay State & Animation
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<Place[]>([]);
  const [recentPlaces, setRecentPlaces] = useState<Place[]>([]);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  // Offline state
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  // Route & Visual State
  const [routeInfo, setRouteInfo] = useState<{ distanceKm: number; durationMins: number } | null>(
    null
  );
  const [isSwapRotated, setIsSwapRotated] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Fallback coordinates from last known location or GEO.DEFAULT_CENTER
  const fallbackCoords = useMemo(() => {
    try {
      const raw = localStorage.getItem('campus-rides-last-known-loc');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.lat === 'number' && typeof parsed.lng === 'number') {
          return { lat: parsed.lat, lng: parsed.lng };
        }
      }
    } catch {}
    return GEO.DEFAULT_CENTER;
  }, []);

  // Request actual geolocation fix
  const requestCurrentPosition = useCallback(
    (onSuccessCallback?: () => void) => {
      if (typeof window !== 'undefined' && window.isSecureContext === false) {
        setToastMessage('Location needs HTTPS or localhost');
        setTimeout(() => setToastMessage(null), 4000);
        return;
      }

      if (!navigator.geolocation) {
        setToastMessage('Geolocation is not supported by your browser.');
        setTimeout(() => setToastMessage(null), 3500);
        return;
      }

      setIsLocating(true);
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setIsLocating(false);
          const { latitude, longitude, accuracy } = pos.coords;
          const loc = { lat: latitude, lng: longitude, accuracy };
          setUserLocation(loc);
          setShowLocationOffBanner(false);
          try {
            localStorage.setItem('campus-rides-last-known-loc', JSON.stringify({ lat: latitude, lng: longitude }));
          } catch {}

          // Save as default pickup: "Current location"
          const currentLocPlace: Place = {
            id: 'current-location',
            name: 'Current location',
            area: 'Your GPS position',
            lat: latitude,
            lng: longitude,
          };
          setPickupPlace(currentLocPlace);

          onSuccessCallback?.();
        },
        (error) => {
          setIsLocating(false);
          if (error.code === error.PERMISSION_DENIED) {
            setShowLocationOffBanner(true);
          } else {
            setToastMessage('Could not retrieve GPS location.');
            setTimeout(() => setToastMessage(null), 3500);
          }
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 30000,
        }
      );
    },
    []
  );

  // 1. Initial Permission Flow Check on First Home Load
  useEffect(() => {
    let mounted = true;

    const checkPermissionAndInit = async () => {
      // Insecure context check
      if (typeof window !== 'undefined' && window.isSecureContext === false) {
        setToastMessage('Location needs HTTPS or localhost');
        setTimeout(() => setToastMessage(null), 4500);
        setPickupPlace({
          id: 'current-location',
          name: 'Current location',
          area: '',
          lat: fallbackCoords.lat,
          lng: fallbackCoords.lng,
        });
        return;
      }

      // Check navigator.permissions if supported
      if (navigator.permissions && navigator.permissions.query) {
        try {
          const status = await navigator.permissions.query({ name: 'geolocation' });
          if (!mounted) return;

          if (status.state === 'granted') {
            requestCurrentPosition();
          } else if (status.state === 'prompt') {
            const dismissed = sessionStorage.getItem('campus-loc-prompt-dismissed');
            if (!dismissed) {
              setShowPermissionDialog(true);
            } else {
              setPickupPlace({
                id: 'current-location',
                name: 'Current location',
                area: '',
                lat: fallbackCoords.lat,
                lng: fallbackCoords.lng,
              });
            }
          } else if (status.state === 'denied') {
            setShowLocationOffBanner(true);
            setPickupPlace({
              id: 'current-location',
              name: 'Current location',
              area: '',
              lat: fallbackCoords.lat,
              lng: fallbackCoords.lng,
            });
          }
        } catch {
          setShowPermissionDialog(true);
        }
      } else {
        setShowPermissionDialog(true);
      }
    };

    checkPermissionAndInit();
    return () => {
      mounted = false;
    };
  }, [requestCurrentPosition, fallbackCoords]);

  // Load recents
  useEffect(() => {
    api.getRecentPlaces().then(setRecentPlaces).catch(() => {});
  }, []);

  // Handle Android / browser hardware Back button when search is open
  useEffect(() => {
    const handlePopState = () => {
      if (isSearchExpanded) {
        setIsSearchExpanded(false);
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isSearchExpanded]);

  // Permission Dialog Actions
  const handlePermissionAllow = () => {
    setShowPermissionDialog(false);
    requestCurrentPosition();
  };

  const handlePermissionNotNow = () => {
    setShowPermissionDialog(false);
    setShowLocationOffBanner(true);
    sessionStorage.setItem('campus-loc-prompt-dismissed', 'true');
    if (!pickupPlace) {
      setPickupPlace({
        id: 'current-location',
        name: 'Current location',
        area: '',
        lat: fallbackCoords.lat,
        lng: fallbackCoords.lng,
      });
    }
  };

  // Expand search — push history entry so browser Back closes it
  const handleOpenSearch = () => {
    if (!isSearchExpanded) {
      window.history.pushState({ searchOpen: true }, '');
      setIsSearchExpanded(true);
      // Focus immediately (preventScroll so keyboard opens during slide)
      searchInputRef.current?.focus({ preventScroll: true });
    }
  };

  // Close search
  const handleCloseSearch = () => {
    setIsSearchExpanded(false);
    setActiveIndex(-1);
    searchInputRef.current?.blur();
    if (window.history.state?.searchOpen) {
      window.history.back();
    }
  };

  // Close search when sidebar opens
  useEffect(() => {
    if (isSidebarOpen && isSearchExpanded) {
      handleCloseSearch();
    }
  }, [isSidebarOpen, isSearchExpanded]);

  // 5. Debounced Place Autocomplete (200ms) - Photon exclusively
  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }

    if (!isSearchExpanded) return;

    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions([]);
      setIsLoadingSuggestions(false);
      return;
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setIsOffline(true);
      setSuggestions([]);
      setIsLoadingSuggestions(false);
      return;
    }

    setIsLoadingSuggestions(true);

    debounceTimerRef.current = setTimeout(async () => {
      try {
        const results = await api.searchPlaces(trimmed);
        setSuggestions(results);
        setActiveIndex(-1);
      } catch (err) {
        console.error('Search error:', err);
        setSuggestions([]);
      } finally {
        setIsLoadingSuggestions(false);
      }
    }, 200);

    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, [query, isSearchExpanded]);

  // Select place handler
  const handleSelectPlace = (place: Place) => {
    setDropoffPlace(place);
    api.saveRecentPlace(place);
    api.getRecentPlaces().then(setRecentPlaces);
    handleCloseSearch();
  };

  // Select GPS current location as pickup
  const handleUseCurrentLocation = () => {
    requestCurrentPosition(() => {
      handleCloseSearch();
    });
  };

  // Swap pickup and destination
  const handleSwapLocations = (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsSwapRotated((prev) => !prev);
    const temp = pickupPlace;
    setPickupPlace(dropoffPlace);
    setDropoffPlace(temp);
  };

  // Clear chosen destination
  const handleClearDestination = (e: React.MouseEvent) => {
    e.stopPropagation();
    setDropoffPlace(null);
    setRouteInfo(null);
  };

  // Clear recents
  const handleClearRecents = (e: React.MouseEvent) => {
    e.stopPropagation();
    api.clearRecentPlaces().then(() => setRecentPlaces([]));
  };

  // Navigate to find rides
  const handleFindRides = () => {
    if (!dropoffPlace) return;
    const params = new URLSearchParams();
    if (pickupPlace) {
      params.set('from', pickupPlace.id);
      if (pickupPlace.lat != null) params.set('fromLat', String(pickupPlace.lat));
      if (pickupPlace.lng != null) params.set('fromLng', String(pickupPlace.lng));
      if (pickupPlace.name) params.set('fromName', pickupPlace.name);
    }
    params.set('to', dropoffPlace.id);
    if (dropoffPlace.lat != null) params.set('toLat', String(dropoffPlace.lat));
    if (dropoffPlace.lng != null) params.set('toLng', String(dropoffPlace.lng));
    if (dropoffPlace.name) params.set('toName', dropoffPlace.name);
    if (whenFilter !== 'now') params.set('when', whenFilter);
    navigate(`/search?${params.toString()}`);
  };

  // Keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    const list = query.trim() ? suggestions : recentPlaces;
    const total = list.length;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1 >= total ? 0 : prev + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? total - 1 : prev - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (activeIndex >= 0 && activeIndex < total) {
        handleSelectPlace(list[activeIndex]);
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      handleCloseSearch();
    }
  };

  // Substring highlight helper
  const highlightMatches = (text: string, term: string) => {
    if (!term.trim()) return text;
    const regex = new RegExp(`(${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi');
    const parts = text.split(regex);
    return parts.map((part, i) =>
      regex.test(part) ? (
        <span
          key={i}
          className="text-primary-600 dark:text-primary-400 font-extrabold underline decoration-primary-500/40"
        >
          {part}
        </span>
      ) : (
        part
      )
    );
  };

  return (
    <div className="relative w-full h-full overflow-hidden select-none bg-bg">
      {/* 1. Real OpenStreetMap Map (fills fixed whole screen) */}
      <MapView
        userLocation={userLocation}
        destinationPlace={dropoffPlace}
        fallbackCoords={fallbackCoords}
        onRouteCalculated={(dist, dur) => {
          setRouteInfo({ distanceKm: dist, durationMins: dur });
        }}
        isSearchExpanded={isSearchExpanded}
        onLocateRequest={() => requestCurrentPosition()}
        isLocating={isLocating}
      />

      {/* 2. Top Header (Hamburger + Greeting + Notification Bell) */}
      <div
        style={{ zIndex: 'var(--z-header)' }}
        className={clsx(
          'fixed top-0 left-0 right-0 z-header pt-safe transition-all duration-300 pointer-events-auto',
          isSearchExpanded
            ? '-translate-y-full opacity-0 pointer-events-none'
            : 'translate-y-0 opacity-100'
        )}
      >
        <div className="bg-surface/85 dark:bg-surface/85 backdrop-blur-md border-b border-border/50 shadow-sm">
          <HomeHeader
            currentCoords={userLocation}
            onRequestPermission={() => {
              setShowPermissionDialog(true);
            }}
            isSearchOpen={isSearchExpanded}
          />
        </div>
      </div>

      {/* Dismissible "Location is off" Banner */}
      {showLocationOffBanner && !isSearchExpanded && (
        <div
          style={{ zIndex: 'var(--z-header)' }}
          className="fixed top-16 left-4 right-4 z-header max-w-md mx-auto p-3 bg-surface/95 dark:bg-surface/95 backdrop-blur-md border border-border rounded-xl shadow-lg flex items-center justify-between gap-3 text-xs font-medium text-text animate-form-enter pointer-events-auto"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
            <span className="truncate">
              Location is off. Turn it on in your browser settings.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowLocationOffBanner(false)}
            className="p-1 rounded-md text-text-muted hover:text-text shrink-0"
            aria-label="Dismiss banner"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* 4. Action Button above the bottom search bar when destination is selected */}
      {!isSearchExpanded && dropoffPlace && (
        <div
          style={{
            bottom: 'calc(env(safe-area-inset-bottom, 0px) + 82px)',
            zIndex: 'var(--z-dock)',
          }}
          className={clsx(
            'fixed left-4 right-4 max-w-lg mx-auto z-dock animate-form-enter pointer-events-auto transition-opacity duration-200',
            isSidebarOpen ? 'opacity-0 pointer-events-none' : 'opacity-100'
          )}
          inert={isSidebarOpen ? true : undefined}
        >
          <Button
            type="button"
            variant="primary"
            fullWidth
            size="lg"
            onClick={handleFindRides}
            className="rounded-2xl justify-between shadow-[0_8px_24px_rgba(201,81,0,0.35)]"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-black/15 dark:bg-white/15 flex items-center justify-center">
                <Search className="w-4 h-4 text-white" />
              </div>
              <div className="text-left">
                <span className="block text-xs uppercase tracking-wider opacity-85 font-semibold">
                  Find rides to
                </span>
                <span className="block text-sm font-extrabold truncate max-w-[200px]">
                  {dropoffPlace.name}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 pl-3 border-l border-white/20 text-xs font-bold">
              {routeInfo ? (
                <span>
                  {routeInfo.distanceKm} km · ~{routeInfo.durationMins}m
                </span>
              ) : (
                <span>Search</span>
              )}
            </div>
          </Button>
        </div>
      )}

      {/* 5. DOCK (+ scrim) portaled into document.body */}
      {typeof document !== 'undefined' && createPortal(
        <>
          {/* Scrim — always in DOM, opacity driven by data-open so it fades smoothly */}
          <div
            className="dock-scrim"
            data-open={isSearchExpanded ? 'true' : 'false'}
            onClick={handleCloseSearch}
            aria-hidden="true"
          />

          <div
            className={clsx(
              'dock',
              isSidebarOpen && 'opacity-0 pointer-events-none'
            )}
            data-open={isSearchExpanded ? 'true' : 'false'}
            inert={isSidebarOpen ? true : undefined}
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => e.stopPropagation()}
          >
            <div className="dock-card">
              {/* Dock bar — constant height, NO own margin, border, shadow, or border-radius */}
              <div className="dock-bar">
                {/* --- Bar header row: back arrow / search icon + input + right chip --- */}
                <div
                  role={isSearchExpanded ? undefined : 'button'}
                  tabIndex={isSearchExpanded ? -1 : 0}
                  onClick={!isSearchExpanded ? handleOpenSearch : undefined}
                  onKeyDown={isSearchExpanded ? undefined : (e) => { if (e.key === 'Enter' || e.key === ' ') handleOpenSearch(); }}
                  className={clsx(
                    'flex items-center gap-3 px-4 h-full',
                    !isSearchExpanded && 'cursor-pointer'
                  )}
                >
            {/* Left icon: always the same size container — no circle scaling */}
            {isSearchExpanded ? (
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); handleCloseSearch(); }}
                className="w-8 h-8 rounded-full flex items-center justify-center text-text hover:bg-surface-2 transition-colors active:scale-95 shrink-0"
                aria-label="Back / Close search"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
            ) : (
              <div className="w-8 h-8 flex items-center justify-center shrink-0 text-primary-500">
                <Search className="w-4.5 h-4.5" />
              </div>
            )}

          {/* Search Input Field */}
          <div className="flex-1 min-w-0">
            {isSearchExpanded ? (
              <input
                ref={searchInputRef}
                type="text"
                role="combobox"
                aria-autocomplete="list"
                aria-expanded={isSearchExpanded}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Where to?"
                className="w-full h-10 bg-transparent text-text text-sm font-semibold placeholder:text-text-muted/60 focus:outline-none"
              />
            ) : (
              <div className="flex flex-col justify-center">
                {dropoffPlace ? (
                  <>
                    <span className="text-xs font-bold text-text truncate">
                      {dropoffPlace.name}
                    </span>
                    <span className="text-[10px] text-text-muted truncate">
                      {routeInfo
                        ? `${routeInfo.distanceKm} km · ~${routeInfo.durationMins} mins away`
                        : dropoffPlace.area}
                    </span>
                  </>
                ) : (
                  <span className="text-sm font-medium text-text-muted/80">
                    Where to?
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Right Action: Clear or Pickup Chip in Idle State */}
          {!isSearchExpanded ? (
            dropoffPlace ? (
              <button
                type="button"
                onClick={handleClearDestination}
                className="p-1.5 rounded-full text-text-muted hover:text-text hover:bg-surface-2 transition-colors cursor-pointer"
                title="Clear destination"
                aria-label="Clear destination"
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-2/80 border border-border text-[11px] font-bold text-text-muted shrink-0">
                <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
                <span className="truncate max-w-[120px]">
                  {pickupPlace ? pickupPlace.name.split('-')[0].trim() : 'Current location'}
                </span>
              </div>
            )
          ) : query ? (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSuggestions([]);
                searchInputRef.current?.focus();
              }}
              className="p-1 rounded-full text-text-muted hover:text-text hover:bg-surface-2 transition-colors cursor-pointer"
              aria-label="Clear input text"
            >
              <X className="w-4 h-4" />
            </button>
          ) : null}
          </div>
        </div>
        {/* --- DOCK PANEL: grid-template-rows expands downward, NO own margin, border, shadow, or radius --- */}
        <div className="dock-panel">
          <div className="dock-inner inner">
            <div className="flex flex-col">
            {/* 1. Pickup Row with Location Selector & Swap Button */}
            <div className="px-4 py-2.5 border-b border-border/50 flex items-center justify-between gap-2 shrink-0 bg-surface-2/40">
              <button
                type="button"
                onClick={() => {
                  requestCurrentPosition(() => {
                    setToastMessage('Updated to current location');
                    setTimeout(() => setToastMessage(null), 2500);
                  });
                }}
                className="flex items-center gap-2 flex-1 min-w-0 text-left group cursor-pointer"
                aria-label="Update pickup location"
              >
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 ring-4 ring-emerald-500/20 shrink-0" />
                <div className="flex-1 min-w-0">
                  <span className="text-[9px] font-extrabold uppercase tracking-wider text-text-muted block">
                    PICKUP
                  </span>
                  <span className="text-xs font-bold text-text truncate block group-hover:text-primary-500 transition-colors">
                    {pickupPlace ? pickupPlace.name : 'Current location'}
                  </span>
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-text-muted group-hover:text-text shrink-0" />
              </button>

              <button
                type="button"
                onClick={handleSwapLocations}
                className="w-7 h-7 rounded-full bg-surface hover:bg-surface-2 text-text hover:text-primary-500 border border-border shadow-xs flex items-center justify-center transition-all active:scale-90 shrink-0"
                title="Swap pickup and destination"
                aria-label="Swap pickup and destination"
              >
                <ArrowUpDown
                  className={clsx(
                    'w-3.5 h-3.5 transition-transform duration-300',
                    isSwapRotated ? 'rotate-180' : 'rotate-0'
                  )}
                />
              </button>
            </div>

            {/* 2. "When" Chips: Now, Today, Tomorrow */}
            <div className="px-4 py-2 border-b border-border/40 flex items-center gap-2 shrink-0 bg-surface">
              <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted flex items-center gap-1 mr-1">
                <Calendar className="w-3 h-3 text-primary-500" />
                When:
              </span>
              {[
                { id: 'now', label: 'Now' },
                { id: 'today', label: 'Today' },
                { id: 'tomorrow', label: 'Tomorrow' },
              ].map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => setWhenFilter(chip.id as WhenFilter)}
                  className={clsx(
                    'px-3 py-1 rounded-full text-xs font-bold transition-all',
                    whenFilter === chip.id
                      ? 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-neutral-950 shadow-xs'
                      : 'bg-surface-2 text-text-muted hover:text-text border border-border'
                  )}
                >
                  {chip.label}
                </button>
              ))}
            </div>

            {/* 3. Suggestions & Lists (Scrollable Area) */}
            <div className="flex-1 overflow-y-auto px-2 py-2 overscroll-contain select-text">
              {/* Case A: User typed a query */}
              {query.trim() ? (
                isLoadingSuggestions ? (
                  /* Shimmer Skeleton */
                  <div className="p-3 flex flex-col gap-2.5">
                    {[1, 2, 3].map((n) => (
                      <div
                        key={n}
                        className="h-10 rounded-xl bg-surface-2 animate-pulse flex items-center px-3 gap-3"
                      >
                        <div className="w-5 h-5 rounded-full bg-border" />
                        <div className="flex-1 space-y-1">
                          <div className="h-3 w-1/2 bg-border rounded" />
                          <div className="h-2 w-1/3 bg-border rounded" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : suggestions.length > 0 ? (
                  /* Autocomplete Matches */
                  <div className="flex flex-col gap-0.5">
                    {suggestions.map((place, idx) => (
                      <button
                        key={place.id}
                        type="button"
                        onClick={() => handleSelectPlace(place)}
                        style={{ animationDelay: `${idx * 30}ms` }}
                        className={clsx(
                          'w-full px-3.5 py-2.5 rounded-xl flex items-center gap-3 text-left transition-colors animate-stagger-item',
                          activeIndex === idx
                            ? 'bg-primary-500/15 text-text'
                            : 'hover:bg-surface-2 text-text'
                        )}
                      >
                        <div className="w-7 h-7 rounded-lg bg-surface-2 text-primary-500 flex items-center justify-center shrink-0">
                          <MapPin className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-bold text-text truncate">
                            {highlightMatches(place.name, query)}
                          </div>
                          <div className="text-[10px] text-text-muted truncate">
                            {place.area}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                ) : isOffline ? (
                  <div className="p-4 text-center text-xs text-text-muted flex items-center justify-center gap-2">
                    <WifiOff className="w-4 h-4 text-amber-500" />
                    <span>You are offline</span>
                  </div>
                ) : (
                  <div className="p-4 text-center">
                    <p className="text-xs text-text-muted">
                      No matching places found
                    </p>
                  </div>
                )
              ) : (
                /* Case B: Input is empty -> Current Location + Recents */
                <div className="flex flex-col gap-3 py-1">
                  {/* Current Location Row */}
                  <button
                    type="button"
                    onClick={handleUseCurrentLocation}
                    className="w-full px-3 py-2.5 rounded-xl bg-primary-500/10 hover:bg-primary-500/15 text-primary-700 dark:text-primary-300 flex items-center gap-3 transition-colors text-left"
                  >
                    <div className="w-7 h-7 rounded-lg bg-primary-500 text-white flex items-center justify-center shrink-0">
                      <Navigation className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <span className="text-xs font-bold block">
                        Use my current location
                      </span>
                      <span className="text-[10px] text-text-muted block">
                        Pick up from your GPS position
                      </span>
                    </div>
                  </button>

                  {/* Recent Searches */}
                  {recentPlaces.length > 0 && (
                    <div>
                      <div className="px-2 py-1 flex items-center justify-between text-[11px] font-bold text-text-muted uppercase tracking-wider">
                        <span className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-primary-500" />
                          Recent Searches
                        </span>
                        <button
                          type="button"
                          onClick={handleClearRecents}
                          className="text-[10px] text-primary-600 dark:text-primary-400 font-semibold hover:underline"
                        >
                          Clear
                        </button>
                      </div>

                      <div className="flex flex-col gap-0.5 mt-1">
                        {recentPlaces.map((place, idx) => (
                          <button
                            key={place.id}
                            type="button"
                            onClick={() => handleSelectPlace(place)}
                            style={{ animationDelay: `${idx * 30}ms` }}
                            className={clsx(
                              'w-full px-3 py-2 rounded-xl flex items-center gap-3 text-left transition-colors animate-stagger-item',
                              activeIndex === idx
                                ? 'bg-primary-500/15 text-text'
                                : 'hover:bg-surface-2 text-text'
                            )}
                          >
                            <Clock className="w-3.5 h-3.5 text-text-muted shrink-0" />
                            <div className="flex-1 min-w-0">
                              <span className="text-xs font-semibold text-text truncate block">
                                {place.name}
                              </span>
                              <span className="text-[10px] text-text-muted truncate block">
                                {place.area}
                              </span>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
        </div>
      </div>
    </div>
  </>,
  document.body
)}

      {/* 6. Friendly In-App Location Permission Dialog */}
      {showPermissionDialog && typeof document !== 'undefined' && createPortal(
        <div
          style={{ zIndex: 'var(--z-modal)' }}
          className="fixed inset-0 z-modal flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in pointer-events-auto"
        >
          <div className="w-full max-w-sm bg-surface border border-border rounded-2xl p-5 shadow-2xl flex flex-col gap-4 text-center">
            <div className="w-12 h-12 rounded-full bg-primary-500/10 text-primary-500 flex items-center justify-center mx-auto">
              <MapPin className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-text">Allow location access</h3>
              <p className="text-xs text-text-muted mt-1 leading-relaxed">
                Campus Rides uses your location to show your position and match you with nearby rides.
              </p>
            </div>
            <div className="flex gap-2.5 mt-1">
              <button
                type="button"
                onClick={handlePermissionNotNow}
                className="flex-1 py-2.5 rounded-xl bg-surface-2 text-text text-xs font-semibold hover:bg-border transition-colors cursor-pointer"
              >
                Not now
              </button>
              <button
                type="button"
                onClick={handlePermissionAllow}
                className="flex-1 py-2.5 rounded-xl bg-primary-500 text-white text-xs font-bold hover:bg-primary-600 shadow-md shadow-primary-500/20 transition-all active:scale-95 cursor-pointer"
              >
                Allow
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* 7. Toast Notification */}
      {toastMessage && typeof document !== 'undefined' && createPortal(
        <div
          style={{ zIndex: 'var(--z-toast)' }}
          className="fixed top-20 left-4 right-4 z-toast max-w-sm mx-auto p-3 bg-surface/95 dark:bg-surface/95 backdrop-blur-md border border-border rounded-xl shadow-xl flex items-center gap-2.5 text-xs font-semibold text-text animate-form-enter pointer-events-auto"
        >
          <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
          <span>{toastMessage}</span>
        </div>,
        document.body
      )}
    </div>
  );
};

export default Home;

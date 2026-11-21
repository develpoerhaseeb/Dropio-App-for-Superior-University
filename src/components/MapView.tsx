import { useEffect, useState, useMemo, useRef } from 'react';
import type React from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Polyline,
  Circle,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import { Locate, Loader2 } from 'lucide-react';
import { getRoute, type RouteResult } from '../api/routing';
import { GEO } from '../config/geo';
import type { Place } from '../types';
import clsx from 'clsx';

// Centralized Pin Colors
export const PIN_COLORS = {
  userLocation: '#FF8A1F', // Orange (--primary)
  destination: '#EF4444',  // Red
};

// Google-Maps-Style Teardrop Pins using inline SVG
// Pin Anchor is at [16, 42] so the bottom tip sits exactly on the coordinate.
function createTeardropPin(color: string, label?: string) {
  return L.divIcon({
    className: 'custom-teardrop-pin',
    iconSize: [32, 42],
    iconAnchor: [16, 42],
    html: `
      <div style="position: relative; width: 32px; height: 42px; display: flex; align-items: center; justify-content: center; pointer-events: none;">
        <svg width="32" height="42" viewBox="0 0 32 42" fill="none" style="overflow: visible;">
          <!-- Ground Shadow -->
          <ellipse cx="16" cy="41" rx="9" ry="3" fill="rgba(0, 0, 0, 0.28)" class="animate-shadow-scale" />
          <!-- Pin Body -->
          <g class="animate-pin-drop">
            <path d="M16 0C7.163 0 0 7.163 0 16c0 11.8 14.2 24.3 15.3 25.2.4.3 1 .3 1.4 0C17.8 40.3 32 27.8 32 16 32 7.163 24.837 0 16 0z" fill="${color}" stroke="#ffffff" stroke-width="1.5" />
            <circle cx="16" cy="15" r="5.5" fill="#ffffff" />
          </g>
        </svg>
        ${
          label
            ? `
          <div style="position: absolute; bottom: 44px; left: 50%; transform: translateX(-50%); background: rgba(18, 18, 20, 0.88); color: #fff; font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 9999px; white-space: nowrap; box-shadow: 0 2px 8px rgba(0,0,0,0.3); border: 1px solid rgba(255,255,255,0.18); pointer-events: none;">
            ${label}
          </div>
        `
            : ''
        }
      </div>
    `,
  });
}

// Controller enforcing camera discipline (STRICTLY NO AUTO-RECENTER ON DRAG/ZOOM)
interface MapCameraControllerProps {
  userLocation: { lat: number; lng: number } | null;
  destination: Place | null;
  routeCoordinates: [number, number][];
  onRegisterLocate: (fn: () => void) => void;
  onMapReady: (map: L.Map) => void;
}

const MapCameraController: React.FC<MapCameraControllerProps> = ({
  userLocation,
  destination,
  routeCoordinates,
  onRegisterLocate,
  onMapReady,
}) => {
  const map = useMap();
  const hasInitialFlyRef = useRef(false);
  const lastFittedDestIdRef = useRef<string | null>(null);

  useEffect(() => {
    onMapReady(map);
  }, [map, onMapReady]);

  // 1. Initial fly to user location ONCE on first fix
  useEffect(() => {
    if (userLocation && !hasInitialFlyRef.current) {
      hasInitialFlyRef.current = true;
      map.flyTo([userLocation.lat, userLocation.lng], 16, {
        animate: true,
        duration: 1.5,
      });
    }
  }, [userLocation, map]);

  // 2. Programmatic locate button trigger: flyTo user's pin with zoom = max(current zoom, 15)
  useEffect(() => {
    onRegisterLocate(() => {
      if (userLocation) {
        const targetZoom = Math.max(map.getZoom(), 15);
        map.flyTo([userLocation.lat, userLocation.lng], targetZoom, {
          animate: true,
          duration: 1.2,
        });
      }
    });
  }, [userLocation, map, onRegisterLocate]);

  // 3. Fit bounds ONCE when a destination is selected
  useEffect(() => {
    if (destination) {
      if (lastFittedDestIdRef.current !== destination.id) {
        lastFittedDestIdRef.current = destination.id;
        if (routeCoordinates.length > 0) {
          const bounds = L.latLngBounds(routeCoordinates.map((c) => L.latLng(c[0], c[1])));
          map.fitBounds(bounds, {
            padding: [90, 70],
            maxZoom: 15,
            animate: true,
          });
        } else if (userLocation) {
          const bounds = L.latLngBounds([
            [userLocation.lat, userLocation.lng],
            [destination.lat, destination.lng],
          ]);
          map.fitBounds(bounds, {
            padding: [90, 70],
            maxZoom: 15,
            animate: true,
          });
        }
      }
    } else {
      lastFittedDestIdRef.current = null;
    }
  }, [destination, routeCoordinates, userLocation, map]);

  return null;
};

export interface MapViewProps {
  userLocation: { lat: number; lng: number; accuracy?: number } | null;
  destinationPlace: Place | null;
  fallbackCoords?: { lat: number; lng: number } | null;
  onRouteCalculated?: (distanceKm: number, durationMins: number) => void;
  isSearchExpanded?: boolean;
  onLocateRequest?: () => void;
  isLocating?: boolean;
  className?: string;
}

export const MapView: React.FC<MapViewProps> = ({
  userLocation,
  destinationPlace,
  fallbackCoords,
  onRouteCalculated,
  isSearchExpanded = false,
  onLocateRequest,
  isLocating = false,
  className,
}) => {
  const mapRef = useRef<L.Map | null>(null);
  const flyToUserLocRef = useRef<(() => void) | null>(null);

  // Initial center: user location > fallback coords > country-level default
  const initialCenter: [number, number] = useMemo(() => {
    if (userLocation) return [userLocation.lat, userLocation.lng];
    if (fallbackCoords) return [fallbackCoords.lat, fallbackCoords.lng];
    return [GEO.DEFAULT_CENTER.lat, GEO.DEFAULT_CENTER.lng];
  }, [userLocation, fallbackCoords]);

  const initialZoom = userLocation ? 16 : fallbackCoords ? 14 : GEO.DEFAULT_ZOOM;

  // Route state
  const [route, setRoute] = useState<RouteResult | null>(null);
  const [isStraightLine, setIsStraightLine] = useState(false);

  // Calculate route when pickup & destination are available
  useEffect(() => {
    let cancelled = false;

    if (userLocation && destinationPlace) {
      getRoute(
        { lat: userLocation.lat, lng: userLocation.lng },
        { lat: destinationPlace.lat, lng: destinationPlace.lng }
      ).then((res) => {
        if (cancelled) return;
        setRoute(res);
        setIsStraightLine(res.coordinates.length <= 2);
        onRouteCalculated?.(res.distanceKm, res.durationMins);
      });
    } else {
      setRoute(null);
      setIsStraightLine(false);
    }

    return () => {
      cancelled = true;
    };
  }, [userLocation, destinationPlace, onRouteCalculated]);

  // Handle locate button click: invokes GPS refresh and flies to pin
  const handleLocateClick = () => {
    if (onLocateRequest) {
      onLocateRequest();
    }
    if (flyToUserLocRef.current) {
      flyToUserLocRef.current();
    }
  };

  return (
    <div
      className={clsx(
        'fixed inset-0 w-full h-full overflow-hidden select-none z-map',
        className
      )}
      style={{ zIndex: 'var(--z-map)' }}
      aria-label="Interactive Map"
    >
      <MapContainer
        center={initialCenter}
        zoom={initialZoom}
        zoomControl={false}
        attributionControl={false}
        className="w-full h-full"
      >
        {/* OpenStreetMap Real Tile Layer */}
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />

        {/* Camera Movement Controller (Strict camera discipline) */}
        <MapCameraController
          userLocation={userLocation}
          destination={destinationPlace}
          routeCoordinates={route?.coordinates || []}
          onRegisterLocate={(fn) => {
            flyToUserLocRef.current = fn;
          }}
          onMapReady={(map) => {
            mapRef.current = map;
          }}
        />

        {/* 1. USER LOCATION PIN (Orange teardrop with faint accuracy circle) */}
        {userLocation && (
          <>
            {userLocation.accuracy && userLocation.accuracy > 0 && (
              <Circle
                center={[userLocation.lat, userLocation.lng]}
                radius={Math.min(userLocation.accuracy, 400)}
                pathOptions={{
                  color: PIN_COLORS.userLocation,
                  fillColor: PIN_COLORS.userLocation,
                  fillOpacity: 0.08,
                  weight: 1,
                }}
              />
            )}
            <Marker
              position={[userLocation.lat, userLocation.lng]}
              icon={createTeardropPin(PIN_COLORS.userLocation, 'You are here')}
            />
          </>
        )}

        {/* 2. DESTINATION PIN (Red teardrop, shown only when destination chosen) */}
        {destinationPlace && (
          <Marker
            position={[destinationPlace.lat, destinationPlace.lng]}
            icon={createTeardropPin(PIN_COLORS.destination, destinationPlace.name)}
          />
        )}

        {/* 3. Route Polyline */}
        {route && route.coordinates.length > 0 && (
          <>
            {/* Outer Glow Polyline */}
            <Polyline
              positions={route.coordinates}
              pathOptions={{
                color: PIN_COLORS.userLocation,
                weight: 8,
                opacity: 0.35,
                lineCap: 'round',
                lineJoin: 'round',
              }}
            />
            {/* Inner Vibrant Polyline */}
            <Polyline
              positions={route.coordinates}
              pathOptions={{
                color: '#FF6A00',
                weight: 4.5,
                opacity: 0.95,
                lineCap: 'round',
                lineJoin: 'round',
                dashArray: isStraightLine ? '8, 8' : undefined,
              }}
            />
          </>
        )}
      </MapContainer>

      {/* Dim Overlay when Search Input is Expanded */}
      <div
        className={clsx(
          'absolute inset-0 bg-black/40 backdrop-blur-[2px] transition-opacity duration-380 pointer-events-none z-10',
          isSearchExpanded ? 'opacity-100' : 'opacity-0'
        )}
      />

      {/* Subtle attribution strictly kept visible (bottom-left) */}
      <div
        className="absolute bottom-2 left-2 z-map-controls pointer-events-auto"
        style={{ zIndex: 'var(--z-map-controls)' }}
      >
        <div className="px-2 py-0.5 rounded bg-surface/75 dark:bg-surface/85 backdrop-blur-md border border-border/60 text-[10px] font-medium text-text-muted shadow-sm flex items-center gap-1">
          <span>© OpenStreetMap contributors</span>
        </div>
      </div>

      {/* Round Green "My Location" Button (Right Side, Above Search Bar) */}
      <div
        className="absolute right-4 bottom-[84px] z-map-controls pointer-events-auto"
        style={{ zIndex: 'var(--z-map-controls)' }}
      >
        <button
          type="button"
          onClick={handleLocateClick}
          disabled={isLocating}
          className={clsx(
            'w-11 h-11 rounded-full bg-emerald-500 hover:bg-emerald-600 text-white shadow-lg shadow-emerald-500/25 flex items-center justify-center transition-all active:scale-90 cursor-pointer',
            isLocating && 'opacity-90'
          )}
          title="My location"
          aria-label="Fly to current position"
        >
          {isLocating ? (
            <Loader2 className="w-5 h-5 animate-spin text-white" />
          ) : (
            <Locate className="w-5 h-5 text-white" />
          )}
        </button>
      </div>
    </div>
  );
};

export default MapView;

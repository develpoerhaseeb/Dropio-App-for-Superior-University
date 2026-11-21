import { useEffect, useRef, useMemo } from 'react';
import type React from 'react';
import {
  MapContainer,
  TileLayer,
  Marker,
  Polyline,
  useMap,
} from 'react-leaflet';
import L from 'leaflet';
import { Clock, Navigation, Loader2 } from 'lucide-react';
import clsx from 'clsx';

export interface RoutePoint {
  name: string;
  lat: number;
  lng: number;
}

interface OfferMapPreviewProps {
  pickup: RoutePoint | null;
  destination: RoutePoint | null;
  stops?: RoutePoint[];
  routeCoordinates?: [number, number][];
  distanceKm?: number;
  durationMins?: number;
  isLoadingRoute?: boolean;
  isFallbackRoute?: boolean;
  className?: string;
}

// Teardrop pins with SVG
function createCustomPin(color: string, label?: string, stopNumber?: number) {
  const content = stopNumber ? (
    `<text x="16" y="19" text-anchor="middle" fill="#ffffff" font-size="11" font-weight="bold">${stopNumber}</text>`
  ) : (
    `<circle cx="16" cy="15" r="5" fill="#ffffff" />`
  );

  return L.divIcon({
    className: 'offer-teardrop-pin',
    iconSize: [32, 42],
    iconAnchor: [16, 42],
    html: `
      <div style="position: relative; width: 32px; height: 42px; display: flex; align-items: center; justify-content: center; pointer-events: none;">
        <svg width="32" height="42" viewBox="0 0 32 42" fill="none" style="overflow: visible;">
          <ellipse cx="16" cy="41" rx="9" ry="3" fill="rgba(0, 0, 0, 0.28)" />
          <path d="M16 0C7.163 0 0 7.163 0 16c0 11.8 14.2 24.3 15.3 25.2.4.3 1 .3 1.4 0C17.8 40.3 32 27.8 32 16 32 7.163 24.837 0 16 0z" fill="${color}" stroke="#ffffff" stroke-width="1.5" />
          ${content}
        </svg>
        ${
          label
            ? `<div style="position: absolute; bottom: 44px; left: 50%; transform: translateX(-50%); background: rgba(18, 18, 20, 0.88); color: #fff; font-size: 10px; font-weight: 700; padding: 2px 7px; border-radius: 9999px; white-space: nowrap; box-shadow: 0 2px 8px rgba(0,0,0,0.3); border: 1px solid rgba(255,255,255,0.18); pointer-events: none;">${label}</div>`
            : ''
        }
      </div>
    `,
  });
}

// Controller to auto-fit bounds when route or points change
const MapBoundsController: React.FC<{
  points: [number, number][];
}> = ({ points }) => {
  const map = useMap();
  const prevPointsRef = useRef<string>('');

  useEffect(() => {
    if (points.length === 0) return;
    const key = points.map((p) => `${p[0].toFixed(4)},${p[1].toFixed(4)}`).join('|');
    if (key === prevPointsRef.current) return;
    prevPointsRef.current = key;

    try {
      const bounds = L.latLngBounds(points.map((p) => L.latLng(p[0], p[1])));
      map.fitBounds(bounds, {
        padding: [45, 45],
        maxZoom: 15,
        animate: true,
      });
    } catch {}
  }, [points, map]);

  return null;
};

export const OfferMapPreview: React.FC<OfferMapPreviewProps> = ({
  pickup,
  destination,
  stops = [],
  routeCoordinates = [],
  distanceKm,
  durationMins,
  isLoadingRoute = false,
  isFallbackRoute = false,
  className,
}) => {
  // Center calculation
  const defaultCenter: [number, number] = useMemo(() => {
    if (pickup) return [pickup.lat, pickup.lng];
    if (destination) return [destination.lat, destination.lng];
    return [31.4815, 74.303]; // Default campus city center
  }, [pickup, destination]);

  // Points to fit
  const fitPoints: [number, number][] = useMemo(() => {
    if (routeCoordinates.length > 1) {
      return routeCoordinates;
    }
    const pts: [number, number][] = [];
    if (pickup) pts.push([pickup.lat, pickup.lng]);
    stops.forEach((s) => pts.push([s.lat, s.lng]));
    if (destination) pts.push([destination.lat, destination.lng]);
    return pts;
  }, [pickup, stops, destination, routeCoordinates]);

  return (
    <div
      className={clsx(
        'relative w-full h-[35vh] min-h-[220px] max-h-[380px] rounded-2xl overflow-hidden border border-border shadow-sm select-none',
        className
      )}
    >
      <MapContainer
        center={defaultCenter}
        zoom={pickup && destination ? 13 : 15}
        zoomControl={false}
        attributionControl={false}
        className="w-full h-full"
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
        />

        <MapBoundsController points={fitPoints} />

        {/* Pickup Pin */}
        {pickup && (
          <Marker
            position={[pickup.lat, pickup.lng]}
            icon={createCustomPin('#FF8A1F', pickup.name)}
          />
        )}

        {/* Stop Pins */}
        {stops.map((stop, index) => (
          <Marker
            key={`stop-${index}-${stop.lat}-${stop.lng}`}
            position={[stop.lat, stop.lng]}
            icon={createCustomPin('#8B5CF6', stop.name, index + 1)}
          />
        ))}

        {/* Destination Pin */}
        {destination && (
          <Marker
            position={[destination.lat, destination.lng]}
            icon={createCustomPin('#EF4444', destination.name)}
          />
        )}

        {/* Route Polylines */}
        {routeCoordinates.length > 1 && (
          <>
            {/* Glow */}
            <Polyline
              positions={routeCoordinates}
              pathOptions={{
                color: '#FF8A1F',
                weight: 7,
                opacity: 0.35,
                lineCap: 'round',
                lineJoin: 'round',
              }}
            />
            {/* Main orange route */}
            <Polyline
              positions={routeCoordinates}
              pathOptions={{
                color: '#FF6A00',
                weight: 4,
                opacity: 0.95,
                lineCap: 'round',
                lineJoin: 'round',
                dashArray: isFallbackRoute ? '8, 8' : undefined,
              }}
            />
          </>
        )}
      </MapContainer>

      {/* Distance and Duration Floating Badge */}
      <div className="absolute top-3 left-3 z-10 pointer-events-none">
        {isLoadingRoute ? (
          <div className="px-3 py-1.5 rounded-xl bg-surface/90 dark:bg-surface/95 backdrop-blur-md border border-border/80 shadow-md flex items-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-primary-500" />
            <span className="text-xs font-semibold text-text">Calculating route...</span>
          </div>
        ) : distanceKm !== undefined && durationMins !== undefined && destination ? (
          <div className="px-3 py-1.5 rounded-xl bg-surface/90 dark:bg-surface/95 backdrop-blur-md border border-border/80 shadow-md flex items-center gap-2.5">
            <div className="flex items-center gap-1 text-primary-600 dark:text-primary-400 font-bold text-xs">
              <Navigation className="w-3.5 h-3.5" />
              <span>{distanceKm} km</span>
            </div>
            <span className="text-border text-xs">•</span>
            <div className="flex items-center gap-1 text-text-muted font-medium text-xs">
              <Clock className="w-3.5 h-3.5 text-text-muted" />
              <span>{durationMins} min{durationMins === 1 ? '' : 's'}</span>
            </div>
          </div>
        ) : (
          <div className="px-3 py-1.5 rounded-xl bg-surface/90 dark:bg-surface/95 backdrop-blur-md border border-border/80 shadow-md">
            <span className="text-xs font-medium text-text-muted">
              Select destination to preview route
            </span>
          </div>
        )}
      </div>

      {/* Attribution */}
      <div className="absolute bottom-1 left-2 z-10 pointer-events-none">
        <span className="text-[9px] text-text-muted/80 bg-surface/80 px-1.5 py-0.5 rounded backdrop-blur-xs">
          © OpenStreetMap
        </span>
      </div>

      {/* Loading Shimmer Bar */}
      {isLoadingRoute && (
        <div className="absolute inset-x-0 bottom-0 h-1 bg-primary-500/20 overflow-hidden z-20">
          <div className="w-full h-full bg-primary-500 animate-pulse" />
        </div>
      )}
    </div>
  );
};

export default OfferMapPreview;

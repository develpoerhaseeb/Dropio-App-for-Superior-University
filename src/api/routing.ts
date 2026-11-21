export interface RouteResult {
  coordinates: [number, number][]; // [lat, lng] array
  distanceKm: number;
  durationMins: number;
  summary?: string;
}

// In-memory route cache: key is "lng1,lat1;lng2,lat2"
const routeCache = new Map<string, RouteResult>();

/**
 * Fetch a driving route from the public OSRM routing server.
 * Coordinates are passed as { lat, lng }.
 * Falls back to a straight-line route if the network request fails or times out.
 */
export async function getRoute(
  from: { lat: number; lng: number },
  to: { lat: number; lng: number }
): Promise<RouteResult> {
  // Format key: lng,lat;lng,lat (OSRM uses lon,lat)
  const cacheKey = `${from.lng.toFixed(5)},${from.lat.toFixed(5)};${to.lng.toFixed(5)},${to.lat.toFixed(5)}`;
  if (routeCache.has(cacheKey)) {
    return routeCache.get(cacheKey)!;
  }

  const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);

    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`OSRM error: ${response.statusText}`);
    }

    const data = await response.json();
    if (data.code !== 'Ok' || !data.routes || data.routes.length === 0) {
      throw new Error('No route found');
    }

    const route = data.routes[0];
    // GeoJSON coordinates are [lng, lat] -> convert to Leaflet [lat, lng]
    const coordinates: [number, number][] = route.geometry.coordinates.map(
      (coord: [number, number]) => [coord[1], coord[0]]
    );

    const distanceKm = Math.round((route.distance / 1000) * 10) / 10;
    const durationMins = Math.max(1, Math.round(route.duration / 60));

    const result: RouteResult = {
      coordinates,
      distanceKm,
      durationMins,
      summary: route.legs?.[0]?.summary || undefined,
    };

    routeCache.set(cacheKey, result);
    return result;
  } catch (err) {
    console.warn('[Routing] OSRM routing failed or timed out, using straight-line fallback:', err);

    // Calculate approximate straight-line Haversine distance
    const R = 6371; // km
    const dLat = ((to.lat - from.lat) * Math.PI) / 180;
    const dLng = ((to.lng - from.lng) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((from.lat * Math.PI) / 180) *
        Math.cos((to.lat * Math.PI) / 180) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const dist = Math.round(R * c * 1.3 * 10) / 10; // 1.3 road winding factor
    const dur = Math.max(2, Math.round((dist / 30) * 60)); // assume 30 km/h avg in campus/city

    const fallbackResult: RouteResult = {
      coordinates: [
        [from.lat, from.lng],
        [to.lat, to.lng],
      ],
      distanceKm: dist,
      durationMins: dur,
    };

    // Cache fallback as well so repeat attempts don't spam network
    routeCache.set(cacheKey, fallbackResult);
    return fallbackResult;
  }
}

// Nominatim OpenStreetMap Search with rate limiting and caching
export interface NominatimPlace {
  id: string;
  name: string;
  area: string;
  lat: number;
  lng: number;
}

const nominatimCache = new Map<string, NominatimPlace[]>();
let lastNominatimRequestTime = 0;

/**
 * Perform a Nominatim search with a strict 1-second rate limit and caching.
 * Only called on user action (button click or Enter).
 */
export async function searchNominatim(query: string): Promise<NominatimPlace[]> {
  const cleanQuery = query.trim().toLowerCase();
  if (!cleanQuery) return [];

  if (nominatimCache.has(cleanQuery)) {
    return nominatimCache.get(cleanQuery)!;
  }

  // Ensure at least 1000ms between requests per Nominatim usage policy
  const now = Date.now();
  const timeSinceLast = now - lastNominatimRequestTime;
  if (timeSinceLast < 1000) {
    await new Promise((resolve) => setTimeout(resolve, 1000 - timeSinceLast));
  }
  lastNominatimRequestTime = Date.now();

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&q=${encodeURIComponent(
      query
    )}`;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6000);

    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'Accept-Language': 'en',
      },
    });
    clearTimeout(timeoutId);

    if (!res.ok) throw new Error(`Nominatim error: ${res.statusText}`);
    const data = await res.json();

    const results: NominatimPlace[] = (data || []).map((item: any, idx: number) => {
      const displayName = item.display_name || item.name || query;
      const parts = displayName.split(',').map((s: string) => s.trim());
      const name = parts[0] || query;
      const area = parts.slice(1, 3).join(', ') || 'Map Location';

      return {
        id: `osm-${item.place_id || idx}-${Date.now()}`,
        name,
        area,
        lat: parseFloat(item.lat),
        lng: parseFloat(item.lon),
      };
    });

    nominatimCache.set(cleanQuery, results);
    return results;
  } catch (err) {
    console.warn('[Nominatim] Search failed:', err);
    return [];
  }
}

/**
 * Fetch a multi-stop driving route from the public OSRM server.
 * Points are passed as an array of { lat, lng }.
 * Falls back to straight line segments if OSRM fails.
 */
export async function getMultiStopRoute(
  points: { lat: number; lng: number }[]
): Promise<RouteResult & { isFallback?: boolean }> {
  if (points.length < 2) {
    return { coordinates: [], distanceKm: 0, durationMins: 0, isFallback: false };
  }

  const cacheKey = points.map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
  if (routeCache.has(cacheKey)) {
    return { ...routeCache.get(cacheKey)!, isFallback: false };
  }

  const coordsQuery = points.map((p) => `${p.lng},${p.lat}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/driving/${coordsQuery}?overview=full&geometries=geojson`;

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 6500);

    const response = await fetch(url, { signal: controller.signal });
    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`OSRM error: ${response.statusText}`);
    }

    const data = await response.json();
    if (data.code !== 'Ok' || !data.routes || data.routes.length === 0) {
      throw new Error('No route found');
    }

    const route = data.routes[0];
    const coordinates: [number, number][] = route.geometry.coordinates.map(
      (coord: [number, number]) => [coord[1], coord[0]]
    );

    const distanceKm = Math.round((route.distance / 1000) * 10) / 10;
    const durationMins = Math.max(1, Math.round(route.duration / 60));

    const result: RouteResult = {
      coordinates,
      distanceKm,
      durationMins,
      summary: route.legs?.[0]?.summary || undefined,
    };

    routeCache.set(cacheKey, result);
    return { ...result, isFallback: false };
  } catch (err) {
    console.warn('[Routing] Multi-stop OSRM routing failed, falling back to straight-line:', err);

    // Straight-line fallback connecting all points
    const coordinates: [number, number][] = points.map((p) => [p.lat, p.lng]);
    let totalDist = 0;
    const R = 6371;

    for (let i = 0; i < points.length - 1; i++) {
      const p1 = points[i];
      const p2 = points[i + 1];
      const dLat = ((p2.lat - p1.lat) * Math.PI) / 180;
      const dLng = ((p2.lng - p1.lng) * Math.PI) / 180;
      const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos((p1.lat * Math.PI) / 180) *
          Math.cos((p2.lat * Math.PI) / 180) *
          Math.sin(dLng / 2) *
          Math.sin(dLng / 2);
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      totalDist += R * c * 1.3; // 1.3 road factor
    }

    const dist = Math.round(totalDist * 10) / 10;
    const dur = Math.max(2, Math.round((dist / 30) * 60));

    const fallbackResult: RouteResult = {
      coordinates,
      distanceKm: dist,
      durationMins: dur,
    };

    routeCache.set(cacheKey, fallbackResult);
    return { ...fallbackResult, isFallback: true };
  }
}

/**
 * Reverse geocode GPS coordinate to a readable name.
 * Uses local places if available, then Nominatim, fallback to 'Current location'.
 */
export async function reverseGeocode(lat: number, lng: number): Promise<string> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 4000);

    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=16&addressdetails=1`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { 'Accept-Language': 'en' },
    });
    clearTimeout(timeoutId);

    if (res.ok) {
      const data = await res.json();
      const addr = data.address || {};
      const placeName =
        addr.road ||
        addr.neighbourhood ||
        addr.suburb ||
        addr.amenity ||
        data.name ||
        data.display_name?.split(',')[0];

      if (placeName) {
        return placeName.trim();
      }
    }
  } catch {}

  return 'Current location';
}

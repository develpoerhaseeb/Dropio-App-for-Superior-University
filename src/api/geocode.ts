// Reverse geocoding utility with caching and fallback
// Primary: Photon (Komoot)
// Fallback: Nominatim (OpenStreetMap, rate-limited to 1 req/sec)

const memoryCache = new Map<string, string>();
let lastNominatimRequestTime = 0;
let nominatimQueue: Promise<void> = Promise.resolve();

/**
 * Calculate distance between two coordinates in meters using Haversine formula.
 */
export function calculateDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371e3; // Earth radius in meters
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const dPhi = ((lat2 - lat1) * Math.PI) / 180;
  const dLam = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dPhi / 2) * Math.sin(dPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLam / 2) * Math.sin(dLam / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Fetch reverse geocoded place from Photon (Komoot).
 */
async function fetchPhoton(lat: number, lng: number): Promise<string | null> {
  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000);
    const url = `https://photon.komoot.io/reverse?lon=${lng}&lat=${lat}&lang=en`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
      },
    });
    clearTimeout(timeoutId);

    if (!res.ok) return null;

    const data = await res.json();
    const props = data?.features?.[0]?.properties;
    if (!props) return null;

    const area = props.district ?? props.locality ?? props.street ?? props.name;
    const city = props.city ?? props.county;
    const label = [area, city].filter(Boolean).join(', ');
    return label || null;
  } catch {
    return null;
  }
}

/**
 * Fallback: Fetch reverse geocoded place from Nominatim (OpenStreetMap).
 * Strictly throttled to at most 1 request per second.
 */
async function rateLimitedNominatimFetch(lat: number, lng: number): Promise<string | null> {
  return new Promise<string | null>((resolve) => {
    nominatimQueue = nominatimQueue.then(async () => {
      const now = Date.now();
      const waitMs = Math.max(0, 1000 - (now - lastNominatimRequestTime));
      if (waitMs > 0) {
        await new Promise((r) => setTimeout(r, waitMs));
      }
      lastNominatimRequestTime = Date.now();

      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 6000);
        const nominatimUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&addressdetails=1&lat=${lat}&lon=${lng}`;
        const headers: Record<string, string> = {
          'Accept-Language': 'en',
        };
        if (typeof window === 'undefined') {
          headers['User-Agent'] = 'CampusRidesApp/1.0';
        }

        const res = await fetch(nominatimUrl, {
          signal: controller.signal,
          headers,
        });
        clearTimeout(timeoutId);

        if (!res.ok) {
          resolve(null);
          return;
        }

        const data = await res.json();
        const address = data?.address || {};
        const area =
          address.suburb ??
          address.neighbourhood ??
          address.city_district;
        const city =
          address.city ??
          address.town ??
          address.village;
        const label = [area, city].filter(Boolean).join(', ');
        resolve(label || null);
      } catch {
        resolve(null);
      }
    });
  });
}

/**
 * Reverse geocode coordinates to a readable area/city name.
 * Cached in memory and sessionStorage by coordinates rounded to 3 decimals.
 */
export async function reverseGeocode(lat: number, lng: number): Promise<string> {
  const roundedLat = lat.toFixed(3);
  const roundedLng = lng.toFixed(3);
  const cacheKey = `${roundedLat},${roundedLng}`;
  const storageKey = `campus_rides_rev_geo_${cacheKey}`;

  // 1. Check in-memory cache
  if (memoryCache.has(cacheKey)) {
    return memoryCache.get(cacheKey)!;
  }

  // 2. Check sessionStorage
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const stored = window.sessionStorage.getItem(storageKey);
      if (stored) {
        memoryCache.set(cacheKey, stored);
        return stored;
      }
    }
  } catch {
    // Ignore sessionStorage exceptions
  }

  // 3. Primary: Photon
  let result = await fetchPhoton(lat, lng);

  // 4. Fallback if Photon fails: Nominatim
  if (!result) {
    result = await rateLimitedNominatimFetch(lat, lng);
  }

  if (result) {
    memoryCache.set(cacheKey, result);
    try {
      if (typeof window !== 'undefined' && window.sessionStorage) {
        window.sessionStorage.setItem(storageKey, result);
      }
    } catch {
      // Ignore
    }
    return result;
  }

  return '';
}

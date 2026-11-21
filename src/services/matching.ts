import { MATCH_RADIUS_KM } from '../config/app';
import type { Ride, Place } from '../types';

export interface MatchResult {
  matched: boolean;
  pickupDistanceKm: number;
  dropDistanceKm: number;
  pickupStopIndex: number;
  dropStopIndex: number;
  label?: string;
  score: number; // lower is better match
}

export interface RoutePoint {
  lat: number;
  lng: number;
  distKm: number;
  name?: string;
  isStop?: boolean;
}

/**
 * Calculate the great-circle distance between two points in kilometers
 * using the Haversine formula.
 */
export function haversineDistanceKm(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371; // Earth's radius in kilometers
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Extracts and orders points along the route of a ride.
 * Combines samplePoints and named stops, ordered monotonically from origin to destination.
 */
export function getRideRoutePoints(ride: Ride): RoutePoint[] {
  // If ride has samplePoints from polyline sampling
  if (ride.samplePoints && ride.samplePoints.length > 0) {
    const rawSamplePoints: [number, number][] = ride.samplePoints.map((p) => {
      if (Array.isArray(p)) return [p[0], p[1]];
      return [(p as any).lat, (p as any).lng];
    });

    const routePoints: RoutePoint[] = [];
    let cumDist = 0;
    routePoints.push({
      lat: rawSamplePoints[0][0],
      lng: rawSamplePoints[0][1],
      distKm: 0,
      isStop: false,
    });

    for (let i = 1; i < rawSamplePoints.length; i++) {
      const prev = rawSamplePoints[i - 1];
      const curr = rawSamplePoints[i];
      cumDist += haversineDistanceKm(prev[0], prev[1], curr[0], curr[1]);
      routePoints.push({
        lat: curr[0],
        lng: curr[1],
        distKm: cumDist,
        isStop: false,
      });
    }

    // Insert named stops into the route sequence
    const stops = ride.stops || [];
    for (const stop of stops) {
      if (stop.lat == null || stop.lng == null) continue;
      let bestDist = Infinity;
      let bestRouteDist = 0;
      for (const sp of routePoints) {
        const d = haversineDistanceKm(stop.lat, stop.lng, sp.lat, sp.lng);
        if (d < bestDist) {
          bestDist = d;
          bestRouteDist = sp.distKm;
        }
      }
      routePoints.push({
        lat: stop.lat,
        lng: stop.lng,
        distKm: bestRouteDist,
        name: stop.name,
        isStop: true,
      });
    }

    routePoints.sort((a, b) => a.distKm - b.distKm);
    return routePoints;
  }

  // Fallback for rides with stops: use stops sequence
  if (ride.stops && ride.stops.length > 0) {
    const validStops = ride.stops.filter((s) => s.lat != null && s.lng != null);
    if (validStops.length > 0) {
      let cumDist = 0;
      const points: RoutePoint[] = [
        {
          lat: validStops[0].lat,
          lng: validStops[0].lng,
          distKm: 0,
          name: validStops[0].name,
          isStop: true,
        },
      ];
      for (let i = 1; i < validStops.length; i++) {
        cumDist += haversineDistanceKm(
          validStops[i - 1].lat,
          validStops[i - 1].lng,
          validStops[i].lat,
          validStops[i].lng
        );
        points.push({
          lat: validStops[i].lat,
          lng: validStops[i].lng,
          distKm: cumDist,
          name: validStops[i].name,
          isStop: true,
        });
      }
      return points;
    }
  }

  // Fallback for straight origin / destination
  const fromObj = ride.from as any;
  const toObj = ride.to as any;
  if (fromObj?.lat != null && toObj?.lat != null) {
    const d = haversineDistanceKm(fromObj.lat, fromObj.lng, toObj.lat, toObj.lng);
    return [
      { lat: fromObj.lat, lng: fromObj.lng, distKm: 0, name: fromObj.name, isStop: true },
      { lat: toObj.lat, lng: toObj.lng, distKm: d, name: toObj.name, isStop: true },
    ];
  }

  return [];
}

/**
 * Match a ride against a requested pickup and drop-off place.
 * A ride matches when one of its samplePoints/stops is within MATCH_RADIUS_KM (2 km)
 * of the pickup AND a later point is within MATCH_RADIUS_KM of the drop-off (Haversine).
 */
export function matchRide(ride: Ride, from: Place, to: Place): MatchResult {
  const points = getRideRoutePoints(ride);
  if (points.length < 2) {
    return {
      matched: false,
      pickupDistanceKm: Infinity,
      dropDistanceKm: Infinity,
      pickupStopIndex: -1,
      dropStopIndex: -1,
      score: Infinity,
    };
  }

  let bestPickupIdx = -1;
  let bestDropIdx = -1;
  let minTotalDist = Infinity;
  let minPickupDist = Infinity;
  let minDropDist = Infinity;

  // Find points where pickup point comes before drop-off point
  for (let i = 0; i < points.length; i++) {
    const pickupDist = haversineDistanceKm(from.lat, from.lng, points[i].lat, points[i].lng);
    if (pickupDist <= MATCH_RADIUS_KM) {
      // Point j must be a later point along the route
      for (let j = i + 1; j < points.length; j++) {
        if (points[j].distKm < points[i].distKm) continue;

        const dropDist = haversineDistanceKm(to.lat, to.lng, points[j].lat, points[j].lng);
        if (dropDist <= MATCH_RADIUS_KM) {
          const totalDist = pickupDist + dropDist;
          if (totalDist < minTotalDist) {
            minTotalDist = totalDist;
            minPickupDist = pickupDist;
            minDropDist = dropDist;
            bestPickupIdx = i;
            bestDropIdx = j;
          }
        }
      }
    }
  }

  if (bestPickupIdx === -1 || bestDropIdx === -1) {
    return {
      matched: false,
      pickupDistanceKm: Infinity,
      dropDistanceKm: Infinity,
      pickupStopIndex: -1,
      dropStopIndex: -1,
      score: Infinity,
    };
  }

  // Label: "On your way" / "Near your stop (~1.2 km)"
  let label = 'On your way';
  if (minPickupDist <= 0.5) {
    label = 'On your way';
  } else {
    label = `Near your stop (~${minPickupDist.toFixed(1)} km)`;
  }

  return {
    matched: true,
    pickupDistanceKm: parseFloat(minPickupDist.toFixed(2)),
    dropDistanceKm: parseFloat(minDropDist.toFixed(2)),
    pickupStopIndex: bestPickupIdx,
    dropStopIndex: bestDropIdx,
    label,
    score: minTotalDist,
  };
}

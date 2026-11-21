import { haversineDistanceKm } from './matching';

/**
 * Sample coordinates along a polyline approximately every `everyKm` kilometers.
 *
 * @param polyline Array of [lat, lng] coordinates
 * @param everyKm Interval in kilometers to sample points (defaults to 1 km)
 * @returns Array of sampled [lat, lng] coordinates including origin and destination
 */
export function samplePolyline(
  polyline: [number, number][],
  everyKm: number = 1
): [number, number][] {
  if (!polyline || polyline.length === 0) {
    return [];
  }
  if (polyline.length === 1) {
    return [polyline[0]];
  }

  const sampled: [number, number][] = [polyline[0]];
  let accumulatedDist = 0;

  for (let i = 0; i < polyline.length - 1; i++) {
    const p1 = polyline[i];
    const p2 = polyline[i + 1];
    const segmentDist = haversineDistanceKm(p1[0], p1[1], p2[0], p2[1]);

    if (segmentDist <= 0) continue;

    accumulatedDist += segmentDist;

    while (accumulatedDist >= everyKm) {
      const overshoot = accumulatedDist - everyKm;
      const t = Math.max(0, Math.min(1, (segmentDist - overshoot) / segmentDist));
      const lat = p1[0] + t * (p2[0] - p1[0]);
      const lng = p1[1] + t * (p2[1] - p1[1]);
      sampled.push([lat, lng]);
      accumulatedDist -= everyKm;
    }
  }

  // Ensure destination is included
  const lastPoint = polyline[polyline.length - 1];
  const lastSampled = sampled[sampled.length - 1];
  const distToLast = haversineDistanceKm(
    lastSampled[0],
    lastSampled[1],
    lastPoint[0],
    lastPoint[1]
  );
  if (distToLast > 0.1) {
    sampled.push(lastPoint);
  }

  return sampled;
}

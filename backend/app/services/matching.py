from dataclasses import dataclass
from typing import Any

from app.services.route import haversine_distance_km

MATCH_RADIUS_KM = 2.0


@dataclass
class RoutePoint:
    lat: float
    lng: float
    dist_km: float
    name: str | None = None
    is_stop: bool = False


@dataclass
class MatchResult:
    matched: bool
    pickup_distance_km: float = float("inf")
    drop_distance_km: float = float("inf")
    pickup_stop_index: int = -1
    drop_stop_index: int = -1
    label: str | None = None
    score: float = float("inf")


def get_ride_route_points(
    sample_points: list[Any] | None,
    stops: list[Any] | None = None,
    from_location: Any | None = None,
    to_location: Any | None = None,
) -> list[RoutePoint]:
    """Extract and order points along the route of a ride.

    Combines samplePoints and named stops, ordered monotonically from origin to destination.
    Ported directly from src/services/matching.ts.
    """
    # 1. If ride has samplePoints from polyline sampling
    if sample_points and len(sample_points) > 0:
        raw_samples: list[list[float]] = []
        for p in sample_points:
            if isinstance(p, (list, tuple)):
                raw_samples.append([float(p[0]), float(p[1])])
            elif isinstance(p, dict) and "lat" in p and "lng" in p:
                raw_samples.append([float(p["lat"]), float(p["lng"])])

        if raw_samples:
            route_points: list[RoutePoint] = []
            cum_dist = 0.0
            route_points.append(
                RoutePoint(
                    lat=raw_samples[0][0],
                    lng=raw_samples[0][1],
                    dist_km=0.0,
                    is_stop=False,
                )
            )

            for i in range(1, len(raw_samples)):
                prev = raw_samples[i - 1]
                curr = raw_samples[i]
                cum_dist += haversine_distance_km(prev[0], prev[1], curr[0], curr[1])
                route_points.append(
                    RoutePoint(
                        lat=curr[0],
                        lng=curr[1],
                        dist_km=cum_dist,
                        is_stop=False,
                    )
                )

            # Insert named stops into the route sequence
            if stops:
                for stop in stops:
                    stop_lat = stop.get("lat") if isinstance(stop, dict) else getattr(stop, "lat", None)
                    stop_lng = stop.get("lng") if isinstance(stop, dict) else getattr(stop, "lng", None)
                    stop_name = stop.get("name") if isinstance(stop, dict) else getattr(stop, "name", None)

                    if stop_lat is None or stop_lng is None:
                        continue

                    best_dist = float("inf")
                    best_route_dist = 0.0
                    for sp in route_points:
                        d = haversine_distance_km(stop_lat, stop_lng, sp.lat, sp.lng)
                        if d < best_dist:
                            best_dist = d
                            best_route_dist = sp.dist_km

                    route_points.append(
                        RoutePoint(
                            lat=stop_lat,
                            lng=stop_lng,
                            dist_km=best_route_dist,
                            name=stop_name,
                            is_stop=True,
                        )
                    )

            route_points.sort(key=lambda p: p.dist_km)
            return route_points

    # 2. Fallback for rides with stops: use stops sequence
    if stops and len(stops) > 0:
        valid_stops = []
        for s in stops:
            s_lat = s.get("lat") if isinstance(s, dict) else getattr(s, "lat", None)
            s_lng = s.get("lng") if isinstance(s, dict) else getattr(s, "lng", None)
            s_name = s.get("name") if isinstance(s, dict) else getattr(s, "name", None)
            if s_lat is not None and s_lng is not None:
                valid_stops.append((s_lat, s_lng, s_name))

        if valid_stops:
            cum_dist = 0.0
            points = [
                RoutePoint(
                    lat=valid_stops[0][0],
                    lng=valid_stops[0][1],
                    dist_km=0.0,
                    name=valid_stops[0][2],
                    is_stop=True,
                )
            ]
            for i in range(1, len(valid_stops)):
                cum_dist += haversine_distance_km(
                    valid_stops[i - 1][0],
                    valid_stops[i - 1][1],
                    valid_stops[i][0],
                    valid_stops[i][1],
                )
                points.append(
                    RoutePoint(
                        lat=valid_stops[i][0],
                        lng=valid_stops[i][1],
                        dist_km=cum_dist,
                        name=valid_stops[i][2],
                        is_stop=True,
                    )
                )
            return points

    # 3. Fallback for straight origin / destination
    from_lat = from_location.get("lat") if isinstance(from_location, dict) else getattr(from_location, "lat", None)
    from_lng = from_location.get("lng") if isinstance(from_location, dict) else getattr(from_location, "lng", None)
    from_name = from_location.get("name") if isinstance(from_location, dict) else getattr(from_location, "name", None)

    to_lat = to_location.get("lat") if isinstance(to_location, dict) else getattr(to_location, "lat", None)
    to_lng = to_location.get("lng") if isinstance(to_location, dict) else getattr(to_location, "lng", None)
    to_name = to_location.get("name") if isinstance(to_location, dict) else getattr(to_location, "name", None)

    if from_lat is not None and to_lat is not None:
        d = haversine_distance_km(from_lat, from_lng, to_lat, to_lng)
        return [
            RoutePoint(lat=from_lat, lng=from_lng, dist_km=0.0, name=from_name, is_stop=True),
            RoutePoint(lat=to_lat, lng=to_lng, dist_km=d, name=to_name, is_stop=True),
        ]

    return []


def match_ride(
    sample_points: list[Any] | None,
    stops: list[Any] | None = None,
    from_location: Any | None = None,
    to_location: Any | None = None,
    from_place: dict[str, Any] | None = None,
    to_place: dict[str, Any] | None = None,
) -> MatchResult:
    """Match a ride against a requested pickup and/or drop-off place.

    Rules from spec:
    - Haversine with R = 6371 km. MATCH_RADIUS_KM = 2.0.
    - from -> to: point i within 2 km of from and later point j (distKm >= point i's distKm) within 2 km of to.
      Use pair minimizing pickup distance + drop distance.
    - Labels:
      pickupDistanceKm <= 0.5 -> "On your way"
      <= 2.0 -> "Near your stop (~X.X km)"
      only toPlace given -> match on any point within 2 km of destination and label "Drops near destination"
    """
    points = get_ride_route_points(sample_points, stops, from_location, to_location)
    if not points:
        return MatchResult(matched=False)

    has_from = from_place is not None and "lat" in from_place and "lng" in from_place
    has_to = to_place is not None and "lat" in to_place and "lng" in to_place

    if not has_from and not has_to:
        return MatchResult(matched=False)

    # Destination-only search
    if not has_from and has_to:
        to_lat = float(to_place["lat"])
        to_lng = float(to_place["lng"])
        min_drop_dist = float("inf")
        best_drop_idx = -1

        for j in range(len(points)):
            drop_dist = haversine_distance_km(to_lat, to_lng, points[j].lat, points[j].lng)
            if drop_dist <= MATCH_RADIUS_KM and drop_dist < min_drop_dist:
                min_drop_dist = drop_dist
                best_drop_idx = j

        if best_drop_idx == -1:
            return MatchResult(matched=False)

        return MatchResult(
            matched=True,
            pickup_distance_km=0.0,
            drop_distance_km=round(min_drop_dist, 2),
            pickup_stop_index=-1,
            drop_stop_index=best_drop_idx,
            label="Drops near destination",
            score=min_drop_dist,
        )

    # Origin-only search
    if has_from and not has_to:
        from_lat = float(from_place["lat"])
        from_lng = float(from_place["lng"])
        min_pickup_dist = float("inf")
        best_pickup_idx = -1

        for i in range(len(points)):
            pickup_dist = haversine_distance_km(from_lat, from_lng, points[i].lat, points[i].lng)
            if pickup_dist <= MATCH_RADIUS_KM and pickup_dist < min_pickup_dist:
                min_pickup_dist = pickup_dist
                best_pickup_idx = i

        if best_pickup_idx == -1:
            return MatchResult(matched=False)

        label = "On your way" if min_pickup_dist <= 0.5 else f"Near your stop (~{min_pickup_dist:.1f} km)"
        return MatchResult(
            matched=True,
            pickup_distance_km=round(min_pickup_dist, 2),
            drop_distance_km=0.0,
            pickup_stop_index=best_pickup_idx,
            drop_stop_index=-1,
            label=label,
            score=min_pickup_dist,
        )

    # Both from and to provided
    from_lat = float(from_place["lat"])
    from_lng = float(from_place["lng"])
    to_lat = float(to_place["lat"])
    to_lng = float(to_place["lng"])

    best_pickup_idx = -1
    best_drop_idx = -1
    min_total_dist = float("inf")
    min_pickup_dist = float("inf")
    min_drop_dist = float("inf")

    for i in range(len(points)):
        pickup_dist = haversine_distance_km(from_lat, from_lng, points[i].lat, points[i].lng)
        if pickup_dist <= MATCH_RADIUS_KM:
            for j in range(i, len(points)):
                if points[j].dist_km < points[i].dist_km:
                    continue

                drop_dist = haversine_distance_km(to_lat, to_lng, points[j].lat, points[j].lng)
                if drop_dist <= MATCH_RADIUS_KM:
                    total_dist = pickup_dist + drop_dist
                    if total_dist < min_total_dist:
                        min_total_dist = total_dist
                        min_pickup_dist = pickup_dist
                        min_drop_dist = drop_dist
                        best_pickup_idx = i
                        best_drop_idx = j

    if best_pickup_idx == -1 or best_drop_idx == -1:
        return MatchResult(matched=False)

    if min_pickup_dist <= 0.5:
        label = "On your way"
    else:
        label = f"Near your stop (~{min_pickup_dist:.1f} km)"

    return MatchResult(
        matched=True,
        pickup_distance_km=round(min_pickup_dist, 2),
        drop_distance_km=round(min_drop_dist, 2),
        pickup_stop_index=best_pickup_idx,
        drop_stop_index=best_drop_idx,
        label=label,
        score=min_total_dist,
    )


import math

EARTH_RADIUS_KM = 6371.0


def haversine_distance_km(
    lat1: float, lon1: float, lat2: float, lon2: float
) -> float:
    """Calculate the great-circle distance between two points on the Earth

    in kilometers using the Haversine formula.
    """
    d_lat = math.radians(lat2 - lat1)
    d_lon = math.radians(lon2 - lon1)

    a = (
        math.sin(d_lat / 2.0) ** 2
        + math.cos(math.radians(lat1))
        * math.cos(math.radians(lat2))
        * math.sin(d_lon / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return EARTH_RADIUS_KM * c


def sample_polyline(
    polyline: list[list[float]] | list[tuple[float, float]],
    every_km: float = 1.0,
) -> list[list[float]]:
    """Sample coordinates along a polyline approximately every `every_km` kilometers.

    Ported directly from src/services/route.ts.
    """
    if not polyline:
        return []
    if len(polyline) == 1:
        return [[float(polyline[0][0]), float(polyline[0][1])]]

    sampled: list[list[float]] = [[float(polyline[0][0]), float(polyline[0][1])]]
    accumulated_dist = 0.0

    for i in range(len(polyline) - 1):
        p1 = polyline[i]
        p2 = polyline[i + 1]
        segment_dist = haversine_distance_km(p1[0], p1[1], p2[0], p2[1])

        if segment_dist <= 0:
            continue

        accumulated_dist += segment_dist

        while accumulated_dist >= every_km:
            overshoot = accumulated_dist - every_km
            t = max(0.0, min(1.0, (segment_dist - overshoot) / segment_dist))
            lat = p1[0] + t * (p2[0] - p1[0])
            lng = p1[1] + t * (p2[1] - p1[1])
            sampled.append([round(lat, 6), round(lng, 6)])
            accumulated_dist -= every_km

    # Ensure destination is included if not too close
    last_point = polyline[-1]
    last_sampled = sampled[-1]
    dist_to_last = haversine_distance_km(
        last_sampled[0], last_sampled[1], last_point[0], last_point[1]
    )
    if dist_to_last > 0.1:
        sampled.append([float(last_point[0]), float(last_point[1])])

    return sampled


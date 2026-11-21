from app.services.matching import (
    get_ride_route_points,
    match_ride,
)
from app.services.route import haversine_distance_km, sample_polyline


def test_haversine_distance():
    # Same point -> 0 km
    assert haversine_distance_km(33.6844, 73.0479, 33.6844, 73.0479) == 0.0

    # Islamabad (F-6) to Rawalpindi (Saddar): ~14-16 km
    dist = haversine_distance_km(33.7294, 73.0751, 33.5984, 73.0538)
    assert 13.0 < dist < 17.0

    # 1 degree of latitude is ~111 km
    lat_dist = haversine_distance_km(0.0, 0.0, 1.0, 0.0)
    assert 110.0 < lat_dist < 112.0


def test_sample_polyline_empty_and_single():
    assert sample_polyline([]) == []
    assert sample_polyline([[33.0, 73.0]]) == [[33.0, 73.0]]


def test_sample_polyline_interpolation():
    # Straight line going ~10 km
    # Each degree lat is ~111 km, so 0.09 deg is ~10 km
    polyline = [[33.0, 73.0], [33.09, 73.0]]
    sampled = sample_polyline(polyline, every_km=1.0)

    # Should have starting point, intermediate points roughly 1km apart, and final point
    assert len(sampled) >= 9
    assert sampled[0] == [33.0, 73.0]
    # Check that adjacent points are roughly 1 km apart
    for i in range(len(sampled) - 1):
        step = haversine_distance_km(sampled[i][0], sampled[i][1], sampled[i + 1][0], sampled[i + 1][1])
        assert step <= 1.05


def test_get_ride_route_points_ordering():
    samples = [[33.0, 73.0], [33.01, 73.0], [33.02, 73.0], [33.03, 73.0]]
    stops = [{"name": "Midway", "lat": 33.015, "lng": 73.0}]
    points = get_ride_route_points(samples, stops=stops)

    assert len(points) == 5
    # Points must be ordered monotonically by dist_km
    for i in range(len(points) - 1):
        assert points[i].dist_km <= points[i + 1].dist_km

    # Stop was slotted properly
    stop_pts = [p for p in points if p.is_stop]
    assert len(stop_pts) == 1
    assert stop_pts[0].name == "Midway"


def test_match_ride_labels_and_direction():
    # Route going North: [33.0, 73.0] -> [33.05, 73.0] -> [33.10, 73.0]
    polyline = [[33.0, 73.0], [33.05, 73.0], [33.10, 73.0]]
    samples = sample_polyline(polyline)

    # 1. Matching forward direction close to route (pickup within 0.3 km -> "On your way")
    from_near = {"lat": 33.002, "lng": 73.0}  # ~0.22 km away
    to_near = {"lat": 33.098, "lng": 73.0}    # ~0.22 km away
    res = match_ride(samples, from_place=from_near, to_place=to_near)
    assert res.matched is True
    assert res.label == "On your way"
    assert res.pickup_distance_km <= 0.5

    # 2. Matching forward direction further out (pickup ~1.2 km away -> "Near your stop (~1.2 km)")
    from_mid = {"lat": 33.0, "lng": 73.013}  # ~1.2 km away
    res_mid = match_ride(samples, from_place=from_mid, to_place=to_near)
    assert res_mid.matched is True
    assert "Near your stop" in res_mid.label
    assert 0.5 < res_mid.pickup_distance_km <= 2.0

    # 3. Reverse direction (traveling South while ride goes North) must NOT match
    res_rev = match_ride(samples, from_place=to_near, to_place=from_near)
    assert res_rev.matched is False

    # 4. Far away point (> MATCH_RADIUS_KM 2.0 km) must NOT match
    from_far = {"lat": 33.0, "lng": 73.1}  # ~9 km away
    res_far = match_ride(samples, from_place=from_far, to_place=to_near)
    assert res_far.matched is False

    # 5. Destination-only search gives "Drops near destination"
    res_dest_only = match_ride(samples, from_place=None, to_place=to_near)
    assert res_dest_only.matched is True
    assert res_dest_only.label == "Drops near destination"
    assert res_dest_only.pickup_distance_km == 0.0

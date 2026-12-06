import numpy as np
import pytest

from planner.domain import geo, naming
from planner.domain.models import Maneuver
from planner.domain.timeutil import NonexistentLocalTime, floor_hour, iso_z, local_to_utc


def test_haversine_known_distance():
    dallas, denver = (32.7767, -96.797), (39.7392, -104.9903)
    assert geo.haversine_miles(dallas, denver) == pytest.approx(663, abs=3)
    assert geo.haversine_miles(dallas, dallas) == 0.0


def test_cumulative_scales_to_total():
    pts = [(0.0, 0.0), (0.0, 1.0), (0.0, 2.0)]
    cum = geo.cumulative_miles(pts, total_miles=200.0)
    assert cum[0] == 0.0 and cum[-1] == pytest.approx(200.0) and cum[1] == pytest.approx(100.0)


def test_interpolate_along():
    pts = [(0.0, 0.0), (0.0, 1.0), (1.0, 1.0)]
    cum = [0.0, 10.0, 30.0]
    assert geo.interpolate_along(pts, cum, 0) == (0.0, 0.0)
    assert geo.interpolate_along(pts, cum, 5) == pytest.approx((0.0, 0.5))
    assert geo.interpolate_along(pts, cum, 20) == pytest.approx((0.5, 1.0))
    assert geo.interpolate_along(pts, cum, 99) == (1.0, 1.0)


def test_mercator_roundtrip():
    lat, lon = geo.mercator_inverse(*geo.mercator_xy(39.74, -104.99))
    assert (lat, lon) == pytest.approx((39.74, -104.99))


def test_douglas_peucker_ranking_keeps_corners_and_respects_budget():
    # an "L": long straight legs with a collinear midpoint → midpoint dropped, corner kept
    pts = [(0.0, 0.0), (0.0, 0.5), (0.0, 1.0), (0.5, 1.0), (1.0, 1.0)]
    importance = geo.rank_vertices(pts)
    kept = geo.select_vertices(pts, importance, 3)
    assert kept == [(0.0, 0.0), (0.0, 1.0), (1.0, 1.0)]
    assert geo.select_vertices(pts, importance, 100) == pts
    two = geo.select_vertices(pts, importance, 2)
    assert two == [pts[0], pts[-1]]


def test_simplify_large_noisy_line_stays_within_budget():
    rng = np.random.default_rng(1)
    t = np.linspace(0, 1, 5000)
    pts = [(30 + 5 * x + rng.normal(0, 1e-4), -100 + 8 * x + rng.normal(0, 1e-4)) for x in t]
    importance = geo.rank_vertices(pts)
    kept = geo.select_vertices(pts, importance, 200)
    assert len(kept) <= 200
    assert kept[0] == pts[0] and kept[-1] == pts[-1]


@pytest.mark.parametrize(
    ("raw", "expected"),
    [
        ("I 70", "I-70"),
        ("US 287", "US-287"),
        ("I 35 North", "I-35"),
        ("US 87 West", "US-87"),
        ("Central Expressway South", "Central Expressway"),
        ("I-25", "I-25"),
        ("Main Street", "Main Street"),
    ],
)
def test_street_name_normalisation(raw, expected):
    assert naming.normalize_street_name(raw) == expected


def test_route_name_uses_two_longest_distinct_normalised_names():
    ms = [
        Maneuver(0, 1, 1, 100.0, "I 35 North"),
        Maneuver(1, 2, 1, 50.0, "US 287"),
        Maneuver(2, 3, 1, 70.0, "I 35 South"),  # merges with "I-35" → 170 mi
        Maneuver(3, 4, 1, 5.0, "Elm Street"),
        Maneuver(4, 5, 1, 400.0, None),
    ]
    assert naming.route_name(ms) == "via I-35 & US-287"
    assert naming.route_name([Maneuver(0, 1, 1, 9.0, None)]) == "via local roads"
    assert naming.route_name([Maneuver(0, 1, 1, 9.0, "I 25")]) == "via I-25"


def test_local_to_utc_regular_ambiguous_and_gap():
    from datetime import UTC, datetime

    assert local_to_utc(datetime(2026, 12, 7, 6, 0), "America/Chicago") == datetime(
        2026, 12, 7, 12, 0, tzinfo=UTC
    )
    # 2026-11-01 01:30 happens twice in Chicago: first occurrence is CDT (UTC-5)
    assert local_to_utc(datetime(2026, 11, 1, 1, 30), "America/Chicago") == datetime(
        2026, 11, 1, 6, 30, tzinfo=UTC
    )
    with pytest.raises(NonexistentLocalTime):  # 2026-03-08 02:30 is skipped
        local_to_utc(datetime(2026, 3, 8, 2, 30), "America/Chicago")


def test_time_formatting():
    from datetime import UTC, datetime

    assert floor_hour(datetime(2026, 12, 7, 12, 59, 59, tzinfo=UTC)) == datetime(
        2026, 12, 7, 12, 0, tzinfo=UTC
    )
    assert iso_z(datetime(2026, 12, 7, 12, 0, 0, 600_000, tzinfo=UTC)) == "2026-12-07T12:00:01Z"

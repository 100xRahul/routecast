from __future__ import annotations

import math
from datetime import UTC, datetime
from itertools import pairwise

import numpy as np
import pytest

from planner.domain import eta, geo, heatmap_grid
from planner.domain.models import HourlyForecast, Maneuver
from planner.domain.recommend import RouteMetrics, recommend
from planner.domain.sampling import build_checkpoints, checkpoint_miles
from planner.domain.weather_at import ForecastGapError, required_window, weather_at

HOUR_S = 3600


@pytest.mark.parametrize("interval", [10, 25, 50])
def test_checkpoints_cover_route_and_windows_tile(interval: int) -> None:
    total = 137.0
    miles = checkpoint_miles(total, interval)
    assert miles[:-1] == [k * interval for k in range(len(miles) - 1)]
    assert miles[-1] == total
    checkpoints = build_checkpoints(total, interval)
    assert checkpoints[0].window_start_mile == 0
    assert checkpoints[-1].window_end_mile == total
    assert math.isclose(sum(c.window_miles for c in checkpoints), total)
    assert [c.is_destination for c in checkpoints].count(True) == 1


def test_checkpoint_at_exact_multiple_has_no_duplicate_destination() -> None:
    assert checkpoint_miles(50.0, 25) == [0, 25, 50.0]


def test_drive_time_is_distributed_by_distance_within_each_maneuver() -> None:
    cum = [0.0, 1.0, 4.0, 5.0, 10.0]
    maneuvers = [Maneuver(0, 2, 400, 4.0, None), Maneuver(2, 4, 600, 6.0, None)]
    profile = eta.drive_time_profile(cum, maneuvers, 1000)
    assert profile == pytest.approx([0, 100, 400, 400 + 600 / 6, 1000])
    assert eta.drive_s_at_mile(cum, profile, 7.0) == pytest.approx(700)
    assert eta.mile_at_drive_s(cum, profile, 700) == pytest.approx(7.0)


def test_twenty_hour_drive_with_hos() -> None:
    stops = eta.plan_stops(20 * HOUR_S, apply_hos=True)
    assert [(s.kind, s.trigger_drive_s, s.duration_s) for s in stops] == [
        ("break", 8 * HOUR_S, 1800),
        ("rest", 11 * HOUR_S, 10 * HOUR_S),
        ("break", 19 * HOUR_S, 1800),
    ]
    clock = eta.Clock(stops)
    assert clock.clock_s(20 * HOUR_S) == 31 * HOUR_S
    assert clock.clock_s(8 * HOUR_S) == 8 * HOUR_S
    assert clock.clock_s(8 * HOUR_S + 1) == 8 * HOUR_S + 1 + 1800
    assert clock.drive_s_at_clock(12 * HOUR_S) == 11 * HOUR_S


@pytest.mark.parametrize(
    ("drive_s", "kinds"),
    [
        (8 * HOUR_S, []),
        (8 * HOUR_S + 1, ["break"]),
        (11 * HOUR_S, ["break"]),
        (11 * HOUR_S + 1, ["break", "rest"]),
    ],
)
def test_no_stop_exactly_at_arrival(drive_s: int, kinds: list[str]) -> None:
    assert [s.kind for s in eta.plan_stops(drive_s, apply_hos=True)] == kinds


def test_hos_off_is_identity() -> None:
    assert eta.plan_stops(50 * HOUR_S, apply_hos=False) == []
    assert eta.Clock([]).clock_s(1234.0) == 1234.0


def test_track_is_stationary_during_breaks_and_ends_at_destination() -> None:
    points = [(0.0, 0.0), (0.0, 1.0)]
    clock = eta.Clock([eta.PlannedStop("break", 1800.0, 1800.0)])
    track = eta.build_track(points, [0.0, 100.0], [0.0, 3600.0], clock)
    assert len(track) == 10
    assert track[3] == track[5]
    assert track[3][1] == pytest.approx(0.5)
    assert track[-1] == (0.0, 1.0)


def forecast() -> HourlyForecast:
    return HourlyForecast(
        start=datetime(2026, 12, 7, 12, 0, tzinfo=UTC),
        wind_mph=[10.0, 20.0, 40.0],
        gust_mph=[15.0, 25.0, 45.0],
        rain_in=[0.0, 0.2, 0.6],
        showers_in=[0.0, 0.05, 0.1],
        snow_in=[0.0, 1.0, 2.5],
        temperature_f=[30.0, 40.0, 50.0],
        weather_code=[1, 61, 75],
    )


@pytest.mark.parametrize(
    ("minute", "wind", "rain", "snow", "code"),
    [(0, 10.0, 0.25, 1.0, 1), (30, 15.0, 0.25, 1.0, 61), (29, 10 + 10 * 29 / 60, 0.25, 1.0, 1)],
)
def test_forecast_hour_selection(
    minute: int, wind: float, rain: float, snow: float, code: int
) -> None:
    point = weather_at(forecast(), datetime(2026, 12, 7, 12, minute, tzinfo=UTC))
    assert point.wind_mph == pytest.approx(wind)
    assert point.rain_in_hr == pytest.approx(rain)
    assert point.snow_in_hr == snow
    assert point.weather_code == code


def test_forecast_gap_and_window() -> None:
    with pytest.raises(ForecastGapError):
        weather_at(forecast(), datetime(2026, 12, 7, 14, 0, tzinfo=UTC))
    first = datetime(2026, 12, 7, 12, 40, tzinfo=UTC)
    last = datetime(2026, 12, 8, 3, 5, tzinfo=UTC)
    assert required_window(first, last) == (
        datetime(2026, 12, 7, 12, 0, tzinfo=UTC),
        datetime(2026, 12, 8, 4, 0, tzinfo=UTC),
    )


def metrics(route_id: str, rank: int, **overrides: float) -> RouteMetrics:
    values = {
        "no_travel_miles": 0.0,
        "severe_miles": 0.0,
        "high_miles": 0.0,
        "average_risk": 0.1,
        "trip_time_s": 36000.0,
        **overrides,
    }
    return RouteMetrics(route_id, f"via R{route_id}", rank, **values)


@pytest.mark.parametrize(
    ("loser", "winner", "decided_by", "detail"),
    [
        (
            {"no_travel_miles": 5},
            {"severe_miles": 90},
            "no_travel_miles",
            "Route A: 5.0 No Travel miles vs 0.0 on Route B",
        ),
        (
            {"severe_miles": 25},
            {"high_miles": 80},
            "severe_miles",
            "Route A: 25.0 Severe miles vs 0.0 on Route B",
        ),
        (
            {"high_miles": 10},
            {"high_miles": 2},
            "high_miles",
            "Route A: 10.0 High miles vs 2.0 on Route B",
        ),
        (
            {"average_risk": 0.5},
            {"average_risk": 0.25},
            "average_risk",
            "Route A: average risk 0.500 vs 0.250 on Route B",
        ),
        (
            {"trip_time_s": 40000},
            {"trip_time_s": 40000 - 42 * 60},
            "trip_time_s",
            "Same weather exposure; Route B is 42 min faster",
        ),
        (
            {},
            {},
            "provider_rank",
            "Same weather exposure and trip time; Route B was listed first by the routing provider",
        ),
    ],
)
def test_each_criterion_decides_in_turn(
    loser: dict[str, float], winner: dict[str, float], decided_by: str, detail: str
) -> None:
    recommendation = recommend([metrics("A", 1, **loser), metrics("B", 0, **winner)])
    assert recommendation.route_id == "B"
    assert recommendation.comparisons[0].decided_by == decided_by
    assert recommendation.comparisons[0].detail == detail


def test_time_difference_is_the_difference_of_the_shown_minutes() -> None:
    # 24 h 24 m 20 s shows as 24 h 24 m and 23 h 49 m 40 s as 23 h 50 m: 34 min, not the raw 33.
    slower = metrics("A", 1, trip_time_s=24 * 3600 + 24 * 60 + 20)
    faster = metrics("B", 0, trip_time_s=23 * 3600 + 49 * 60 + 40)
    detail = recommend([slower, faster]).comparisons[0].detail
    assert detail == "Same weather exposure; Route B is 34 min faster"


def test_time_difference_that_shows_as_equal_durations_is_not_a_minute() -> None:
    both_ten_hours = recommend(
        [metrics("A", 1, trip_time_s=36020), metrics("B", 0, trip_time_s=36010)]
    )
    detail = both_ten_hours.comparisons[0].detail
    assert detail == "Same weather exposure; Route B is under 1 min faster"


NO_TRAVEL_FIRST = (
    "has the least No Travel exposure (75.0 mi) but still crosses No Travel conditions."
)
TIES_NO_TRAVEL = "ties Route B on No Travel (100.0 mi) and"
STILL_NO_TRAVEL = "; it still crosses No Travel conditions."
TIES_SEVERE = "ties Route B on Severe (30.0 mi) and"


@pytest.mark.parametrize(
    ("winner", "runner_up", "tail"),
    [
        ({"no_travel_miles": 75}, {"no_travel_miles": 300}, NO_TRAVEL_FIRST),
        (
            {"no_travel_miles": 100, "severe_miles": 250},
            {"no_travel_miles": 100, "severe_miles": 292.7},
            f"{TIES_NO_TRAVEL} has less Severe exposure (250.0 mi){STILL_NO_TRAVEL}",
        ),
        (
            {"no_travel_miles": 100, "high_miles": 40},
            {"no_travel_miles": 100, "high_miles": 60},
            f"{TIES_NO_TRAVEL} has less High exposure (40.0 mi){STILL_NO_TRAVEL}",
        ),
        (
            {"no_travel_miles": 100, "average_risk": 0.412},
            {"no_travel_miles": 100, "average_risk": 0.5},
            f"{TIES_NO_TRAVEL} has a lower average risk (0.412){STILL_NO_TRAVEL}",
        ),
        (
            {"no_travel_miles": 100, "trip_time_s": 8 * 3600 + 51 * 60},
            {"no_travel_miles": 100, "trip_time_s": 9 * 3600},
            f"{TIES_NO_TRAVEL} has a shorter trip (8 h 51 m){STILL_NO_TRAVEL}",
        ),
        (
            {"no_travel_miles": 100},
            {"no_travel_miles": 100},
            f"{TIES_NO_TRAVEL} was listed first by the routing provider{STILL_NO_TRAVEL}",
        ),
        (
            {"severe_miles": 30},
            {"severe_miles": 90},
            "has the least Severe exposure (30.0 mi) but still crosses Severe weather.",
        ),
        (
            {"severe_miles": 30, "high_miles": 5},
            {"severe_miles": 30, "high_miles": 9},
            f"{TIES_SEVERE} has less High exposure (5.0 mi); it still crosses Severe weather.",
        ),
        (
            {"severe_miles": 30},
            {"no_travel_miles": 10},
            "avoids No Travel conditions but still crosses Severe weather (30.0 mi).",
        ),
    ],
)
def test_headline_names_what_beat_the_runner_up(
    winner: dict[str, float], runner_up: dict[str, float], tail: str
) -> None:
    routes = [metrics("A", 0, **winner), metrics("B", 1, **runner_up)]
    assert recommend(routes).headline == f"Route A (via RA) {tail}"


def test_headline_is_decided_by_the_runner_up_not_the_slowest_route() -> None:
    routes = [
        metrics("A", 0, no_travel_miles=100, severe_miles=250),
        metrics("B", 1, no_travel_miles=100, severe_miles=260),
        metrics("C", 2, no_travel_miles=300, severe_miles=0),
    ]
    assert "ties Route B on No Travel (100.0 mi) and has less Severe exposure (250.0 mi)" in (
        recommend(routes).headline
    )


def test_headline_unchanged_sentences() -> None:
    assert (
        recommend([metrics("A", 0)]).headline == "Route A (via RA) is the only truck route found."
    )
    assert recommend([metrics("A", 0), metrics("B", 1)]).headline == (
        "Route A (via RA) is the fastest option; weather exposure is the same on all routes."
    )
    assert recommend([metrics("A", 0), metrics("B", 1, severe_miles=3)]).headline == (
        "Route A (via RA) avoids all Severe weather and has the least weather exposure."
    )
    assert recommend([metrics("A", 0), metrics("B", 1, no_travel_miles=3)]).headline == (
        "Route A (via RA) avoids all No Travel and Severe weather "
        "and has the least weather exposure."
    )
    assert recommend([metrics("A", 0), metrics("B", 1, high_miles=3)]).headline == (
        "Route A (via RA) has the least weather exposure."
    )


def test_rounding_tolerance_and_advisories() -> None:
    tied = recommend(
        [
            metrics("A", 0, severe_miles=25.04, high_miles=1),
            metrics("B", 1, severe_miles=25.0, high_miles=0.5),
        ]
    )
    assert tied.route_id == "B"
    assert tied.comparisons[0].decided_by == "high_miles"
    assert tied.advisory == "severe"
    blocked = recommend([metrics("A", 0, no_travel_miles=4), metrics("B", 1, no_travel_miles=6)])
    assert blocked.advisory == "no_travel"
    clear = recommend([metrics("A", 0), metrics("B", 1, severe_miles=3)])
    assert clear.advisory is None
    assert "avoids all Severe weather" in clear.headline


def test_heatmap_grid_is_mercator_uniform_capped_and_masked() -> None:
    line = [(32.7767, -96.797), (36.0, -100.0), (39.7392, -104.9903)]
    grid = heatmap_grid.build_grid([line], max_cells=450)
    assert 0 < len(grid.cells) <= 450
    assert grid.cols <= 120
    assert grid.rows <= 120
    assert grid.cells == sorted(set(grid.cells))
    ys = [geo.mercator_xy(lat, 0.0)[1] for lat in grid.lats]
    assert all(b - a == pytest.approx(-grid.cell_size_m, rel=1e-6) for a, b in pairwise(ys))
    dense = [
        (a[0] + (b[0] - a[0]) * k / 100, a[1] + (b[1] - a[1]) * k / 100)
        for a, b in pairwise(line)
        for k in range(100)
    ]
    for (lat, lon), index in zip(grid.centers, grid.cells, strict=True):
        assert grid.lats[index // grid.cols] == pytest.approx(lat)
        assert min(geo.haversine_miles((lat, lon), p) for p in dense) < 50.5
    outside = [
        (r, c)
        for r in range(0, grid.rows, 4)
        for c in range(0, grid.cols, 4)
        if r * grid.cols + c not in grid.cells
    ]
    for row, col in outside:
        center = (grid.lats[row], grid.lons[col])
        assert min(geo.haversine_miles(center, p) for p in dense) > 49.5


def test_corridor_membership_uses_distance_to_the_segment_not_sample_points() -> None:
    cell = np.array([[0.7227895324, 0.4642857143]])
    assert heatmap_grid.corridor_mask(cell, [[(0.0, 0.0), (0.0, 1.0)]]).tolist() == [True]
    assert heatmap_grid.corridor_mask(
        cell + np.array([[0.05, 0.0]]), [[(0.0, 0.0), (0.0, 1.0)]]
    ).tolist() == [False]

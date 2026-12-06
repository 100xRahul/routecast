from __future__ import annotations

import math

import pytest
from hypothesis import given
from hypothesis import strategies as st

from planner.domain import risk

LOAD_LB = 10_000


@pytest.mark.parametrize(
    ("wind", "rain", "snow", "load", "level", "rule"),
    [
        (24.99, 0, 0, LOAD_LB, "low", False),
        (25, 0, 0, LOAD_LB, "moderate", False),
        (34.99, 0, 0, LOAD_LB, "moderate", False),
        (35, 0, 0, LOAD_LB, "high", False),
        (44.99, 0, 0, LOAD_LB, "high", False),
        (45, 0, 0, LOAD_LB, "severe", False),
        (54.99, 0, 0, LOAD_LB, "severe", False),
        (55, 0, 0, LOAD_LB, "no_travel", False),
        (0, 0.0999, 0, LOAD_LB, "low", False),
        (0, 0.10, 0, LOAD_LB, "moderate", False),
        (0, 0.25, 0, LOAD_LB, "high", False),
        (0, 0.50, 0, LOAD_LB, "severe", False),
        (0, 1.00, 0, LOAD_LB, "severe", False),
        (0, 1.0001, 0, LOAD_LB, "no_travel", False),
        (0, 0, 0.49, LOAD_LB, "low", False),
        (0, 0, 0.5, LOAD_LB, "moderate", False),
        (0, 0, 1.0, LOAD_LB, "high", False),
        (0, 0, 2.0, LOAD_LB, "severe", False),
        (0, 0, 3.0, LOAD_LB, "severe", False),
        (0, 0, 3.0001, LOAD_LB, "no_travel", False),
        (50, 0, 0, 30_000, "severe", False),
        (50, 0, 0, 30_001, "no_travel", True),
        (40, 0, 0, 40_000, "high", False),
        (40, 0, 0, 40_001, "severe", True),
        (40, 0, 0, 35_000, "high", False),
        (30, 0, 0, 80_000, "moderate", False),
        (30, 0.30, 1.2, LOAD_LB, "high", False),
    ],
)
def test_levels_and_load_rules(
    wind: float, rain: float, snow: float, load: int, level: str, *, rule: bool
) -> None:
    assessment = risk.assess(wind, rain, snow, load)
    assert assessment.level == level
    assert assessment.factors[0].load_rule_applied is rule


def test_drivers_are_conditions_at_the_max_level() -> None:
    assessment = risk.assess(30, 0.30, 1.2, LOAD_LB)
    assert [f.condition for f in assessment.drivers] == ["rain", "snow"]
    assert risk.assess(12, 0, 0, LOAD_LB).drivers == ()


@pytest.mark.parametrize(
    ("wind", "rain", "snow", "load", "summary"),
    [
        (12.3, 0, 0, LOAD_LB, "No significant weather"),
        (27.5, 0, 0, LOAD_LB, "Sustained wind 27.5 mph"),
        (10, 0.30, 1.5, LOAD_LB, "Rainfall 0.3 in/hr; Snowfall 1.5 in/hr"),
        (0, 0, 1.4, LOAD_LB, "Snowfall 1.4 in/hr"),
        (
            38,
            0,
            0,
            42_000,
            (
                "Sustained wind 38 mph with 42,000 lb cargo, "
                "above the 40,000 lb limit for 35 to under 45 mph"
            ),
        ),
        (
            50,
            0,
            0,
            42_000,
            (
                "Sustained wind 50 mph with 42,000 lb cargo, "
                "above the 30,000 lb limit for 45 to under 55 mph"
            ),
        ),
    ],
)
def test_summary_text(wind: float, rain: float, snow: float, load: int, summary: str) -> None:
    assert risk.assess(wind, rain, snow, load).summary == summary


@pytest.mark.parametrize(
    ("wind", "rain", "load", "score"),
    [(0, 0, LOAD_LB, 0.0), (30, 0, LOAD_LB, 1.5), (0, 1.0, LOAD_LB, 3.999), (40, 0, 42_000, 3.0)],
)
def test_score_examples(wind: float, rain: float, load: int, score: float) -> None:
    assert risk.risk_score(wind, rain, 0, load) == pytest.approx(score)


EDGES = [0.0, 25, 35, 45, 55, 0.10, 0.25, 0.50, 1.00, 0.5, 1.0, 2.0, 3.0]
edge_values = st.sampled_from(EDGES).flatmap(
    lambda e: st.sampled_from([e, math.nextafter(e, 0), math.nextafter(e, 1e9)])
)


@given(
    wind=st.one_of(st.floats(0, 120), edge_values),
    rain=st.one_of(st.floats(0, 4), edge_values),
    snow=st.one_of(st.floats(0, 10), edge_values),
    load=st.one_of(st.integers(1, 80_000), st.sampled_from([30_000, 30_001, 40_000, 40_001])),
)
def test_score_floor_matches_level_index(wind: float, rain: float, snow: float, load: int) -> None:
    assessment = risk.assess(wind, rain, snow, load)
    assert min(math.floor(assessment.score), 4) == assessment.level_index


def test_route_summary() -> None:
    summary = risk.summarize_route([0, 1, 3, 4], [10.0, 20.0, 5.0, 5.0])
    assert summary.miles_by_level["moderate"] == 20.0
    assert summary.average_risk == pytest.approx((20 + 15 + 20) / 40)
    assert summary.max_level == "no_travel"
    assert summary.has_no_travel

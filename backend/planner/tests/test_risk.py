import math

import pytest
from hypothesis import given
from hypothesis import strategies as st

from planner.domain import risk

LOAD = 10_000  # below every load threshold


def level_of(wind=0.0, rain=0.0, snow=0.0, load=LOAD) -> str:
    return risk.assess(wind, rain, snow, load).level


@pytest.mark.parametrize(
    ("wind", "expected"),
    [
        (0, "low"),
        (24.99, "low"),
        (25, "moderate"),
        (34.99, "moderate"),
        (35, "high"),
        (44.99, "high"),
        (45, "severe"),
        (54.99, "severe"),
        (55, "no_travel"),
        (80, "no_travel"),
    ],
)
def test_wind_boundaries(wind, expected):
    assert level_of(wind=wind) == expected


@pytest.mark.parametrize(
    ("rain", "expected"),
    [
        (0, "low"),
        (0.0999, "low"),
        (0.10, "moderate"),
        (0.2499, "moderate"),
        (0.25, "high"),
        (0.4999, "high"),
        (0.50, "severe"),
        (0.9999, "severe"),
        (1.00, "severe"),  # inclusive upper bound
        (1.0001, "no_travel"),
        (3.0, "no_travel"),
    ],
)
def test_rain_boundaries(rain, expected):
    assert level_of(rain=rain) == expected


@pytest.mark.parametrize(
    ("snow", "expected"),
    [
        (0, "low"),
        (0.49, "low"),
        (0.5, "moderate"),
        (0.99, "moderate"),
        (1.0, "high"),
        (1.99, "high"),
        (2.0, "severe"),
        (2.99, "severe"),
        (3.0, "severe"),  # inclusive upper bound
        (3.0001, "no_travel"),
        (10, "no_travel"),
    ],
)
def test_snow_boundaries(snow, expected):
    assert level_of(snow=snow) == expected


@pytest.mark.parametrize(
    ("wind", "load", "expected", "rule"),
    [
        (50, 30_000, "severe", False),  # exactly 30,000 does not trigger
        (50, 30_001, "no_travel", True),  # +1 lb does
        (45, 30_001, "no_travel", True),
        (54.99, 80_000, "no_travel", True),
        (40, 40_000, "high", False),  # exactly 40,000 does not trigger
        (40, 40_001, "severe", True),
        (35, 40_001, "severe", True),
        (44.99, 40_001, "severe", True),
        (40, 35_000, "high", False),  # 35,000 lb at 35–44 mph: no rule
        (30, 80_000, "moderate", False),  # below 35 mph load is irrelevant
        (55, 1, "no_travel", False),  # table already covers ≥ 55
    ],
)
def test_load_rules(wind, load, expected, rule):
    result = risk.assess(wind, 0, 0, load)
    assert result.level == expected
    assert result.factors[0].load_rule_applied is rule


def test_condition_is_max_of_factors_and_drivers_lists_ties():
    result = risk.assess(30, 0.30, 1.2, LOAD)  # mod, high, high
    assert result.level == "high"
    assert [f.condition for f in result.drivers] == ["rain", "snow"]
    assert [f.level for f in result.factors] == ["moderate", "high", "high"]


def test_low_has_no_drivers_and_plain_summary():
    result = risk.assess(12.3, 0, 0, LOAD)
    assert result.drivers == ()
    assert result.summary == "Low — no significant weather"


def test_summary_with_load_rule():
    result = risk.assess(38, 0, 0, 42_000)
    assert result.summary == (
        "Severe — wind 38 mph with 42,000 lb load (load rule: >40,000 lb at 35–44 mph)"
    )
    no_travel = risk.assess(50, 0, 0, 42_000)
    assert no_travel.summary == (
        "No Travel — wind 50 mph with 42,000 lb load (load rule: >30,000 lb at 45–54 mph)"
    )


def test_summary_without_load_rule_and_multiple_drivers():
    assert risk.assess(27.5, 0, 0, LOAD).summary == "Moderate — wind 27.5 mph"
    assert risk.assess(10, 0.30, 1.5, LOAD).summary == "High — rain 0.30 in/hr, snow 1.50 in/hr"


def test_score_examples():
    assert risk.risk_score(0, 0, 0, LOAD) == 0.0
    assert math.isclose(risk.risk_score(12.3, 0, 0, LOAD), 12.3 / 25)
    assert math.isclose(risk.risk_score(30, 0, 0, LOAD), 1.5)  # mid-moderate
    assert risk.risk_score(55, 0, 0, LOAD) == 4.0
    assert risk.risk_score(0, 5, 0, LOAD) == 4.0
    assert risk.risk_score(0, 1.00, 0, LOAD) == 3.999  # inclusive Severe endpoint
    assert risk.risk_score(0, 0, 3.0, LOAD) == 3.999
    assert risk.risk_score(40, 0, 0, 42_000) == 3.0  # load rule lifts wind to Severe
    assert risk.risk_score(50, 0, 0, 42_000) == 4.0  # …or to No Travel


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
def test_score_floor_matches_level_index(wind, rain, snow, load):
    """SPEC §7.4 invariant: min(floor(score), 4) == level_index."""
    result = risk.assess(wind, rain, snow, load)
    assert min(math.floor(result.score), 4) == result.level_index
    assert 0.0 <= result.score <= 4.0


def test_route_summary():
    summary = risk.summarize_route([0, 1, 3, 4], [10.0, 20.0, 5.0, 5.0])
    assert summary.miles_by_level == {
        "low": 10.0,
        "moderate": 20.0,
        "high": 0.0,
        "severe": 5.0,
        "no_travel": 5.0,
    }
    assert math.isclose(summary.average_risk, (0 + 20 + 15 + 20) / 40)
    assert summary.max_level == "no_travel"
    assert summary.has_no_travel
    quiet = risk.summarize_route([0, 2], [5.0, 5.0])
    assert quiet.max_level == "high" and not quiet.has_no_travel

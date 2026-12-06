from __future__ import annotations

import math
from bisect import bisect_right
from collections.abc import Sequence
from dataclasses import dataclass

LEVELS: tuple[str, ...] = ("low", "moderate", "high", "severe", "no_travel")
HIGH = 2
SEVERE = 3
NO_TRAVEL = 4

WIND_EDGES = (25.0, 35.0, 45.0, 55.0)
RAIN_EDGES = (0.10, 0.25, 0.50)
RAIN_NO_TRAVEL_ABOVE = 1.00
SNOW_EDGES = (0.5, 1.0, 2.0)
SNOW_NO_TRAVEL_ABOVE = 3.0

HEAVY_LOAD_NO_TRAVEL_LB = 30_000
HEAVY_LOAD_SEVERE_LB = 40_000
INCLUSIVE_ENDPOINT_SCORE = 3.999

WIND_SCORE_EDGES = (0.0, *WIND_EDGES)
RAIN_SCORE_EDGES = (0.0, *RAIN_EDGES, RAIN_NO_TRAVEL_ABOVE)
SNOW_SCORE_EDGES = (0.0, *SNOW_EDGES, SNOW_NO_TRAVEL_ABOVE)

# (wind level the rule fires on, cargo must exceed this many lb, level it raises wind to)
LOAD_RULES = (
    (SEVERE, HEAVY_LOAD_NO_TRAVEL_LB, NO_TRAVEL),
    (HIGH, HEAVY_LOAD_SEVERE_LB, SEVERE),
)

WIND_RULE_TEXT = {
    NO_TRAVEL: f"above the {HEAVY_LOAD_NO_TRAVEL_LB:,} lb limit for 45 to under 55 mph",
    SEVERE: f"above the {HEAVY_LOAD_SEVERE_LB:,} lb limit for 35 to under 45 mph",
}
CONDITION_NOUNS = {"rain": "Rainfall", "snow": "Snowfall"}


def wind_level(wind_mph: float) -> int:
    """SPEC §7.1."""
    return bisect_right(WIND_EDGES, wind_mph)


def rain_level(rain_in_hr: float) -> int:
    """SPEC §7.1: 1.00 in/hr is still Severe."""
    if rain_in_hr > RAIN_NO_TRAVEL_ABOVE:
        return NO_TRAVEL
    return bisect_right(RAIN_EDGES, rain_in_hr)


def snow_level(snow_in_hr: float) -> int:
    """SPEC §7.1: 3.0 in/hr is still Severe."""
    if snow_in_hr > SNOW_NO_TRAVEL_ABOVE:
        return NO_TRAVEL
    return bisect_right(SNOW_EDGES, snow_in_hr)


def apply_load_rules(base_wind_level: int, load_lb: float) -> int:
    """SPEC §7.2: strict thresholds."""
    for fires_on, cargo_above_lb, raised_to in LOAD_RULES:
        if base_wind_level == fires_on and load_lb > cargo_above_lb:
            return raised_to
    return base_wind_level


def piecewise_score(value: float, edges: Sequence[float], *, inclusive_top: bool) -> float:
    """SPEC §7.4: band [lo, hi) of level L maps to [L, L+1); the open top band is 4.0."""
    top = edges[-1]
    if value > top or (value >= top and not inclusive_top):
        return float(NO_TRAVEL)
    if value <= 0:
        return 0.0
    level = min(bisect_right(edges, value) - 1, SEVERE)
    lo, hi = edges[level], edges[level + 1]
    score = level + (value - lo) / (hi - lo)
    if level == SEVERE and inclusive_top:
        return min(score, INCLUSIVE_ENDPOINT_SCORE)
    return min(score, math.nextafter(level + 1, 0))


def risk_score(wind_mph: float, rain_in_hr: float, snow_in_hr: float, load_lb: float) -> float:
    """SPEC §7.4; invariant min(floor(score), 4) == level index."""
    wind = piecewise_score(wind_mph, WIND_SCORE_EDGES, inclusive_top=False)
    wind = max(wind, float(apply_load_rules(wind_level(wind_mph), load_lb)))
    rain = piecewise_score(rain_in_hr, RAIN_SCORE_EDGES, inclusive_top=True)
    snow = piecewise_score(snow_in_hr, SNOW_SCORE_EDGES, inclusive_top=True)
    return max(wind, rain, snow)


@dataclass(frozen=True, slots=True)
class Factor:
    condition: str
    value: float
    unit: str
    level_index: int
    load_rule_applied: bool

    @property
    def level(self) -> str:
        return LEVELS[self.level_index]


@dataclass(frozen=True, slots=True)
class RiskAssessment:
    level_index: int
    score: float
    factors: tuple[Factor, ...]
    drivers: tuple[Factor, ...]
    summary: str

    @property
    def level(self) -> str:
        return LEVELS[self.level_index]


def _trim(value: float, decimals: int) -> str:
    text = f"{value:.{decimals}f}"
    return text.rstrip("0").rstrip(".") if "." in text else text


def _driver_text(factor: Factor, load_lb: float) -> str:
    if factor.condition != "wind":
        return f"{CONDITION_NOUNS[factor.condition]} {_trim(factor.value, 2)} in/hr"
    text = f"Sustained wind {_trim(factor.value, 1)} mph"
    if factor.load_rule_applied:
        text += f" with {load_lb:,.0f} lb cargo, {WIND_RULE_TEXT[factor.level_index]}"
    return text


def assess(wind_mph: float, rain_in_hr: float, snow_in_hr: float, load_lb: float) -> RiskAssessment:
    """SPEC §7.3, on full-precision inputs."""
    base_wind = wind_level(wind_mph)
    raised_wind = apply_load_rules(base_wind, load_lb)
    factors = (
        Factor("wind", wind_mph, "mph", raised_wind, load_rule_applied=raised_wind != base_wind),
        Factor("rain", rain_in_hr, "in/hr", rain_level(rain_in_hr), load_rule_applied=False),
        Factor("snow", snow_in_hr, "in/hr", snow_level(snow_in_hr), load_rule_applied=False),
    )
    level = max(f.level_index for f in factors)
    drivers = tuple(f for f in factors if f.level_index == level) if level else ()
    summary = "; ".join(_driver_text(f, load_lb) for f in drivers) or "No significant weather"
    score = risk_score(wind_mph, rain_in_hr, snow_in_hr, load_lb)
    return RiskAssessment(level, score, factors, drivers, summary)


@dataclass(frozen=True, slots=True)
class RouteRiskSummary:
    miles_by_level: dict[str, float]
    average_risk: float
    max_level_index: int

    @property
    def max_level(self) -> str:
        return LEVELS[self.max_level_index]

    @property
    def has_no_travel(self) -> bool:
        return self.max_level_index == NO_TRAVEL


def summarize_route(levels: Sequence[int], window_miles: Sequence[float]) -> RouteRiskSummary:
    """SPEC §8."""
    miles = dict.fromkeys(LEVELS, 0.0)
    for level, window in zip(levels, window_miles, strict=True):
        miles[LEVELS[level]] += window
    total = sum(window_miles)
    weighted = sum(level * window for level, window in zip(levels, window_miles, strict=True))
    return RouteRiskSummary(miles, weighted / total if total else 0.0, max(levels, default=0))

"""Risk classification, continuous score and route summary (SPEC §7–8)."""

from __future__ import annotations

import math
from bisect import bisect_right
from collections.abc import Sequence
from dataclasses import dataclass

LEVELS: tuple[str, ...] = ("low", "moderate", "high", "severe", "no_travel")
LEVEL_LABELS: dict[str, str] = {
    "low": "Low",
    "moderate": "Moderate",
    "high": "High",
    "severe": "Severe",
    "no_travel": "No Travel",
}
NO_TRAVEL = 4

# §7.1 lower band edges (inclusive) for Moderate, High, Severe, No Travel.
WIND_EDGES = (25.0, 35.0, 45.0, 55.0)
# Rain/snow: Severe's upper bound is inclusive, so No Travel is "strictly greater than".
RAIN_EDGES = (0.10, 0.25, 0.50)
RAIN_NO_TRAVEL_ABOVE = 1.00
SNOW_EDGES = (0.5, 1.0, 2.0)
SNOW_NO_TRAVEL_ABOVE = 3.0

# §7.2 load rules (strict ">").
HEAVY_LOAD_NO_TRAVEL_LB = 30_000  # with 45 ≤ w < 55
HEAVY_LOAD_SEVERE_LB = 40_000  # with 35 ≤ w < 45

_INCLUSIVE_ENDPOINT_SCORE = 3.999  # §7.4: score for r = 1.00 / s = 3.0 must stay in [3, 4)


def wind_level(wind_mph: float) -> int:
    """Base wind level before load rules (§7.1)."""
    return bisect_right(WIND_EDGES, wind_mph)


def rain_level(rain_in_hr: float) -> int:
    """Rain level; 1.00 in/hr is still Severe (§7.1)."""
    if rain_in_hr > RAIN_NO_TRAVEL_ABOVE:
        return NO_TRAVEL
    return bisect_right(RAIN_EDGES, rain_in_hr)


def snow_level(snow_in_hr: float) -> int:
    """Snow level; 3.0 in/hr is still Severe (§7.1)."""
    if snow_in_hr > SNOW_NO_TRAVEL_ABOVE:
        return NO_TRAVEL
    return bisect_right(SNOW_EDGES, snow_in_hr)


def apply_load_rules(base_wind_level: int, load_lb: float) -> int:
    """Raise the wind level for heavy loads (§7.2). Thresholds are strict."""
    if base_wind_level == 3 and load_lb > HEAVY_LOAD_NO_TRAVEL_LB:
        return NO_TRAVEL
    if base_wind_level == 2 and load_lb > HEAVY_LOAD_SEVERE_LB:
        return 3
    return base_wind_level


def _piecewise(value: float, edges: Sequence[float], inclusive_top: bool) -> float:
    """Map ``value`` to [0, 4] with band ``[lo, hi)`` of level L → ``[L, L+1)`` (§7.4).

    ``edges`` are the five points ``0, e1, e2, e3, e4``; the open top band maps to 4.0.
    """
    top = edges[-1]
    if value > top or (value >= top and not inclusive_top):
        return 4.0
    if value <= 0:
        return 0.0
    level = min(bisect_right(edges, value) - 1, 3)
    lo, hi = edges[level], edges[level + 1]
    score = level + (value - lo) / (hi - lo)
    cap = (
        _INCLUSIVE_ENDPOINT_SCORE if level == 3 and inclusive_top else math.nextafter(level + 1, 0)
    )
    return min(score, cap)


_WIND_SCORE_EDGES = (0.0, *WIND_EDGES)
_RAIN_SCORE_EDGES = (0.0, *RAIN_EDGES, RAIN_NO_TRAVEL_ABOVE)
_SNOW_SCORE_EDGES = (0.0, *SNOW_EDGES, SNOW_NO_TRAVEL_ABOVE)


def condition_scores(
    wind_mph: float, rain_in_hr: float, snow_in_hr: float, load_lb: float
) -> tuple[float, float, float]:
    """Continuous (wind, rain, snow) scores (§7.4); wind is lifted by load rules."""
    wind = _piecewise(wind_mph, _WIND_SCORE_EDGES, inclusive_top=False)
    raised = apply_load_rules(wind_level(wind_mph), load_lb)
    wind = max(wind, float(raised))
    rain = _piecewise(rain_in_hr, _RAIN_SCORE_EDGES, inclusive_top=True)
    snow = _piecewise(snow_in_hr, _SNOW_SCORE_EDGES, inclusive_top=True)
    return wind, rain, snow


def risk_score(wind_mph: float, rain_in_hr: float, snow_in_hr: float, load_lb: float) -> float:
    """Overall continuous score in [0, 4] (§7.4). Invariant: ``min(floor(s), 4) == level``."""
    return max(0.0, min(4.0, max(condition_scores(wind_mph, rain_in_hr, snow_in_hr, load_lb))))


@dataclass(frozen=True, slots=True)
class Factor:
    condition: str  # "wind" | "rain" | "snow"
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


def _num(value: float, decimals: int) -> str:
    text = f"{value:.{decimals}f}"
    return text.rstrip("0").rstrip(".") if "." in text else text


def _driver_text(f: Factor, load_lb: float) -> str:
    if f.condition == "wind":
        text = f"wind {_num(f.value, 1)} mph"
        if f.load_rule_applied:
            if f.level_index == NO_TRAVEL:
                rule = f">{HEAVY_LOAD_NO_TRAVEL_LB:,} lb at 45–54 mph"
            else:
                rule = f">{HEAVY_LOAD_SEVERE_LB:,} lb at 35–44 mph"
            text += f" with {load_lb:,.0f} lb load (load rule: {rule})"
        return text
    return f"{f.condition} {f.value:.2f} in/hr"


def assess(wind_mph: float, rain_in_hr: float, snow_in_hr: float, load_lb: float) -> RiskAssessment:
    """Classify one checkpoint (§7.3). Uses full-precision inputs."""
    base = wind_level(wind_mph)
    raised = apply_load_rules(base, load_lb)
    factors = (
        Factor("wind", wind_mph, "mph", raised, raised != base),
        Factor("rain", rain_in_hr, "in/hr", rain_level(rain_in_hr), False),
        Factor("snow", snow_in_hr, "in/hr", snow_level(snow_in_hr), False),
    )
    level = max(f.level_index for f in factors)
    drivers = tuple(f for f in factors if f.level_index == level) if level > 0 else ()
    if level == 0:
        summary = "Low — no significant weather"
    else:
        detail = ", ".join(_driver_text(f, load_lb) for f in drivers)
        summary = f"{LEVEL_LABELS[LEVELS[level]]} — {detail}"
    return RiskAssessment(
        level, risk_score(wind_mph, rain_in_hr, snow_in_hr, load_lb), factors, drivers, summary
    )


@dataclass(frozen=True, slots=True)
class RouteRiskSummary:
    miles_by_level: dict[str, float]
    average_risk: float
    max_level_index: int
    has_no_travel: bool

    @property
    def max_level(self) -> str:
        return LEVELS[self.max_level_index]


def summarize_route(levels: Sequence[int], window_miles: Sequence[float]) -> RouteRiskSummary:
    """Aggregate checkpoint windows into route totals (§8)."""
    miles = dict.fromkeys(LEVELS, 0.0)
    for level, w in zip(levels, window_miles, strict=True):
        miles[LEVELS[level]] += w
    total = sum(window_miles)
    average = (
        sum(lv * w for lv, w in zip(levels, window_miles, strict=True)) / total if total else 0.0
    )
    max_level = max(levels) if levels else 0
    return RouteRiskSummary(miles, average, max_level, max_level == NO_TRAVEL)

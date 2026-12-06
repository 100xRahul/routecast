"""Route ranking, explanation and advisory (SPEC §9)."""

from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass

CRITERIA: tuple[str, ...] = (
    "no_travel_miles",
    "severe_miles",
    "high_miles",
    "average_risk",
    "trip_time_s",
    "provider_rank",
)

NO_TRAVEL_ADVISORY = (
    "Every route crosses No-Travel conditions. Delay departure — use the forecast slider "
    "to find a safer window."
)
SEVERE_ADVISORY = (
    "Every route crosses Severe weather. Consider delaying departure — use the forecast "
    "slider to find a safer window."
)


@dataclass(frozen=True, slots=True)
class RouteMetrics:
    route_id: str
    name: str
    provider_rank: int
    no_travel_miles: float
    severe_miles: float
    high_miles: float
    average_risk: float
    trip_time_s: float


@dataclass(frozen=True, slots=True)
class Comparison:
    route_id: str
    decided_by: str
    detail: str


@dataclass(frozen=True, slots=True)
class Recommendation:
    route_id: str
    headline: str
    comparisons: list[Comparison]
    advisory: str | None
    advisory_message: str | None
    ranks: dict[str, int]  # route_id → 1-based rank


def ranking_key(m: RouteMetrics) -> tuple[float, ...]:
    """Ascending sort key with rounding so float noise cannot decide (§9)."""
    return (
        round(m.no_travel_miles, 1),
        round(m.severe_miles, 1),
        round(m.high_miles, 1),
        round(m.average_risk, 3),
        round(m.trip_time_s),
        m.provider_rank,
    )


def _duration_text(seconds: float) -> str:
    minutes = max(1, round(seconds / 60))
    if minutes < 60:
        return f"{minutes} min"
    hours, rest = divmod(minutes, 60)
    return f"{hours} h {rest} min" if rest else f"{hours} h"


def _detail(criterion: str, loser: RouteMetrics, winner: RouteMetrics) -> str:
    lid, wid = loser.route_id, winner.route_id
    miles = {
        "no_travel_miles": ("No-Travel", loser.no_travel_miles, winner.no_travel_miles),
        "severe_miles": ("Severe", loser.severe_miles, winner.severe_miles),
        "high_miles": ("High", loser.high_miles, winner.high_miles),
    }
    if criterion in miles:
        label, lv, wv = miles[criterion]
        return f"Route {lid}: {lv:.1f} {label} miles vs {wv:.1f} on Route {wid}"
    if criterion == "average_risk":
        return (
            f"Route {lid}: average risk {loser.average_risk:.3f} vs "
            f"{winner.average_risk:.3f} on Route {wid}"
        )
    if criterion == "trip_time_s":
        gap = loser.trip_time_s - winner.trip_time_s
        return f"Same weather exposure; Route {wid} is {_duration_text(gap)} faster"
    return (
        f"Same weather exposure and trip time; Route {wid} was listed first by the routing provider"
    )


def _headline(winner: RouteMetrics, others: Sequence[RouteMetrics]) -> str:
    label = f"Route {winner.route_id} ({winner.name})"
    if not others:
        return f"{label} is the only truck route found."
    if winner.no_travel_miles > 0:
        return (
            f"{label} has the least No-Travel exposure ({winner.no_travel_miles:.1f} mi) "
            "but still crosses No-Travel conditions."
        )
    if winner.severe_miles > 0:
        return (
            f"{label} has the least Severe exposure ({winner.severe_miles:.1f} mi) "
            "but still crosses Severe weather."
        )
    weather_keys = {ranking_key(m)[:4] for m in (winner, *others)}
    if len(weather_keys) == 1:
        return f"{label} is the fastest option; weather exposure is the same on all routes."
    if any(m.no_travel_miles > 0 for m in others):
        return f"{label} avoids all No-Travel and Severe weather and is the safest option."
    if any(m.severe_miles > 0 for m in others):
        return f"{label} avoids all Severe weather and is the safest option."
    return f"{label} has the lowest weather risk and is the safest option."


def recommend(routes: Sequence[RouteMetrics]) -> Recommendation:
    """Rank routes, explain what separated each from the winner, and derive the advisory (§9)."""
    ordered = sorted(routes, key=ranking_key)
    winner, others = ordered[0], ordered[1:]
    win_key = ranking_key(winner)
    comparisons: list[Comparison] = []
    for route in sorted(others, key=lambda r: r.provider_rank):
        key = ranking_key(route)
        idx = next(i for i, (a, b) in enumerate(zip(key, win_key, strict=True)) if a != b)
        criterion = CRITERIA[idx]
        comparisons.append(Comparison(route.route_id, criterion, _detail(criterion, route, winner)))

    if winner.no_travel_miles > 0:
        advisory, message = "no_travel", NO_TRAVEL_ADVISORY
    elif winner.severe_miles > 0:
        advisory, message = "severe", SEVERE_ADVISORY
    else:
        advisory = message = None
    return Recommendation(
        route_id=winner.route_id,
        headline=_headline(winner, others),
        comparisons=comparisons,
        advisory=advisory,
        advisory_message=message,
        ranks={r.route_id: i + 1 for i, r in enumerate(ordered)},
    )

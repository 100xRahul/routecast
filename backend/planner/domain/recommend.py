from __future__ import annotations

from collections.abc import Sequence
from dataclasses import dataclass

from .timeutil import round_minutes, round_seconds

CRITERIA: tuple[str, ...] = (
    "no_travel_miles",
    "severe_miles",
    "high_miles",
    "average_risk",
    "trip_time_s",
    "provider_rank",
)
MINUTES_PER_HOUR = 60
CROSSED = {
    "no_travel_miles": ("No Travel", "No Travel conditions"),
    "severe_miles": ("Severe", "Severe weather"),
}

NO_TRAVEL_ADVISORY = (
    "Every route crosses No Travel conditions at this departure time. The forecast timeline "
    "shows when conditions ease; plan again with a later departure."
)
SEVERE_ADVISORY = (
    "Every route crosses Severe weather at this departure time. The forecast timeline "
    "shows when conditions ease; consider a later departure."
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
    ranks: dict[str, int]


def ranking_key(m: RouteMetrics) -> tuple[float, ...]:
    """SPEC §9: ascending tuple, rounded so float noise cannot decide."""
    return (
        round(m.no_travel_miles, 1),
        round(m.severe_miles, 1),
        round(m.high_miles, 1),
        round(m.average_risk, 3),
        round_seconds(m.trip_time_s),
        m.provider_rank,
    )


def _split_minutes(minutes: int) -> tuple[int, int]:
    return divmod(minutes, MINUTES_PER_HOUR)


def _gap_text(loser: RouteMetrics, winner: RouteMetrics) -> str:
    """The difference of the minute-rounded trip times, as a client's shown durations subtract."""
    minutes = round_minutes(loser.trip_time_s) - round_minutes(winner.trip_time_s)
    if minutes < 1:
        return "under 1 min"
    hours, rest = _split_minutes(minutes)
    if not hours:
        return f"{rest} min"
    return f"{hours} h {rest} min" if rest else f"{hours} h"


def _trip_time_text(metrics: RouteMetrics) -> str:
    """The route row's trip time: `8 h 51 m`, `42 m`."""
    hours, rest = _split_minutes(round_minutes(metrics.trip_time_s))
    return f"{hours} h {rest:02d} m" if hours else f"{rest} m"


def _detail(criterion: str, loser: RouteMetrics, winner: RouteMetrics) -> str:
    miles = {
        "no_travel_miles": ("No Travel", loser.no_travel_miles, winner.no_travel_miles),
        "severe_miles": ("Severe", loser.severe_miles, winner.severe_miles),
        "high_miles": ("High", loser.high_miles, winner.high_miles),
    }
    if criterion in miles:
        label, loser_miles, winner_miles = miles[criterion]
        text = f"{loser_miles:.1f} {label} miles vs {winner_miles:.1f} on Route {winner.route_id}"
        return f"Route {loser.route_id}: {text}"
    others = {
        "average_risk": (
            f"Route {loser.route_id}: average risk {loser.average_risk:.3f} vs "
            f"{winner.average_risk:.3f} on Route {winner.route_id}"
        ),
        "trip_time_s": (
            f"Same weather exposure; Route {winner.route_id} is {_gap_text(loser, winner)} faster"
        ),
    }
    return others.get(
        criterion,
        f"Same weather exposure and trip time; Route {winner.route_id} "
        "was listed first by the routing provider",
    )


def _first_difference(route: RouteMetrics, winner_key: tuple[float, ...]) -> str:
    return next(
        criterion
        for criterion, mine, best in zip(CRITERIA, ranking_key(route), winner_key, strict=True)
        if mine != best
    )


def _lead(criterion: str, winner: RouteMetrics) -> str:
    """The clause naming what put the winner ahead of a route it ties on the crossed level."""
    clauses = {
        "severe_miles": f"has less Severe exposure ({winner.severe_miles:.1f} mi)",
        "high_miles": f"has less High exposure ({winner.high_miles:.1f} mi)",
        "average_risk": f"has a lower average risk ({winner.average_risk:.3f})",
        "trip_time_s": f"has a shorter trip ({_trip_time_text(winner)})",
    }
    return clauses.get(criterion, "was listed first by the routing provider")


def _crossing_headline(
    winner: RouteMetrics, runner_up: RouteMetrics, criterion: str, own_criterion: str, miles: float
) -> str:
    """The winner crosses a level: name the criterion that beat the runner-up."""
    label = f"Route {winner.route_id} ({winner.name})"
    level, hazard = CROSSED[own_criterion]
    if criterion == own_criterion:
        return (
            f"{label} has the least {level} exposure ({miles:.1f} mi) but still crosses {hazard}."
        )
    if criterion == "no_travel_miles":
        return f"{label} avoids No Travel conditions but still crosses {hazard} ({miles:.1f} mi)."
    return (
        f"{label} ties Route {runner_up.route_id} on {level} ({miles:.1f} mi) and "
        f"{_lead(criterion, winner)}; it still crosses {hazard}."
    )


def _headline(winner: RouteMetrics, others: Sequence[RouteMetrics]) -> str:
    label = f"Route {winner.route_id} ({winner.name})"
    if not others:
        return f"{label} is the only truck route found."
    runner_up = others[0]
    criterion = _first_difference(runner_up, ranking_key(winner))
    if winner.no_travel_miles > 0:
        return _crossing_headline(
            winner, runner_up, criterion, "no_travel_miles", winner.no_travel_miles
        )
    if winner.severe_miles > 0:
        return _crossing_headline(winner, runner_up, criterion, "severe_miles", winner.severe_miles)
    same_weather = len({ranking_key(m)[:4] for m in (winner, *others)}) == 1
    outcome = "has the least weather exposure."
    if same_weather:
        outcome = "is the fastest option; weather exposure is the same on all routes."
    elif any(m.no_travel_miles > 0 for m in others):
        outcome = "avoids all No Travel and Severe weather and has the least weather exposure."
    elif any(m.severe_miles > 0 for m in others):
        outcome = "avoids all Severe weather and has the least weather exposure."
    return f"{label} {outcome}"


def _advisory(winner: RouteMetrics) -> tuple[str, str] | tuple[None, None]:
    if winner.no_travel_miles > 0:
        return "no_travel", NO_TRAVEL_ADVISORY
    if winner.severe_miles > 0:
        return "severe", SEVERE_ADVISORY
    return None, None


def recommend(routes: Sequence[RouteMetrics]) -> Recommendation:
    """SPEC §9."""
    ordered = sorted(routes, key=ranking_key)
    winner, others = ordered[0], ordered[1:]
    winner_key = ranking_key(winner)
    comparisons = []
    for route in sorted(others, key=lambda r: r.provider_rank):
        criterion = _first_difference(route, winner_key)
        comparisons.append(Comparison(route.route_id, criterion, _detail(criterion, route, winner)))
    advisory, advisory_message = _advisory(winner)
    return Recommendation(
        route_id=winner.route_id,
        headline=_headline(winner, others),
        comparisons=comparisons,
        advisory=advisory,
        advisory_message=advisory_message,
        ranks={r.route_id: i + 1 for i, r in enumerate(ordered)},
    )

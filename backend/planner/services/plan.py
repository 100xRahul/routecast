from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from django.conf import settings
from rest_framework.exceptions import ValidationError

from planner.domain import eta, geo, naming, recommend, risk, sampling
from planner.domain.models import HourlyForecast, LatLon, RawRoute
from planner.domain.timeutil import floor_hour, iso_z, round_seconds
from planner.domain.weather_at import required_window, weather_at
from planner.domain.wmo import describe_weather_code
from planner.providers import open_meteo, valhalla
from planner.providers.errors import UnexpectedPayloadError
from planner.services.timezones import timezone_at

DISPLAY_MAX_VERTICES = 3000
CORRIDOR_MAX_VERTICES = 200
ROUTE_IDS = "ABC"
ROUTES_REQUESTED = 3
INTERVALS_MILES = [10, 25, 50]

Forecasts = dict[open_meteo.RoundedCoord, HourlyForecast]


@dataclass(frozen=True, slots=True)
class Place:
    lat: float
    lon: float
    label: str
    timezone: str


@dataclass(frozen=True, slots=True)
class PlanRequest:
    origin: Place
    destination: Place
    departure_local: str
    departure_utc: datetime
    load_weight_lb: int
    interval_miles: int
    apply_hos: bool


@dataclass(frozen=True, slots=True)
class RouteCalc:
    raw: RawRoute
    cum_miles: list[float]
    drive_s: list[float]
    clock: eta.Clock
    checkpoints: list[sampling.Checkpoint]
    positions: list[LatLon]
    etas: list[datetime]


def _round(value: float, digits: int) -> float:
    return round(value, digits) + 0.0


def _lonlat(points: list[LatLon]) -> list[list[float]]:
    return [[round(lon, 5), round(lat, 5)] for lat, lon in points]


def _zone(lat: float, lon: float) -> str:
    zone = timezone_at(lat, lon)
    if zone is None:
        raise UnexpectedPayloadError("routing", f"no time zone at {lat},{lon}")
    return zone


def _calc_route(raw: RawRoute, req: PlanRequest) -> RouteCalc:
    cum = geo.cumulative_miles(raw.shape, raw.distance_miles)
    drive = eta.drive_time_profile(cum, raw.maneuvers, raw.drive_time_s)
    clock = eta.Clock(eta.plan_stops(drive[-1], apply_hos=req.apply_hos))
    checkpoints = sampling.build_checkpoints(raw.distance_miles, req.interval_miles)
    return RouteCalc(
        raw=raw,
        cum_miles=cum,
        drive_s=drive,
        clock=clock,
        checkpoints=checkpoints,
        positions=[geo.interpolate_along(raw.shape, cum, cp.mile) for cp in checkpoints],
        etas=[
            req.departure_utc
            + timedelta(seconds=clock.clock_s(eta.drive_s_at_mile(cum, drive, cp.mile)))
            for cp in checkpoints
        ],
    )


def _unique_locations(positions: list[list[LatLon]]) -> int:
    return len({open_meteo.round_coord(p) for route in positions for p in route})


def _check_weather_budget(calcs: list[RouteCalc], req: PlanRequest) -> None:
    limit = settings.PLAN_MAX_WEATHER_LOCATIONS
    needed = _unique_locations([c.positions for c in calcs])
    if needed <= limit:
        return
    fitting = [
        n
        for n in INTERVALS_MILES
        if n > req.interval_miles
        and _unique_locations(
            [
                [
                    geo.interpolate_along(c.raw.shape, c.cum_miles, m)
                    for m in sampling.checkpoint_miles(c.raw.distance_miles, n)
                ]
                for c in calcs
            ]
        )
        <= limit
    ]
    message = (
        f"This trip needs {needed} weather points at {req.interval_miles}-mile checkpoints. "
        f"The free forecast service allows {limit} per plan"
    )
    if fitting:
        message += f", so choose {' or '.join(str(n) for n in fitting)} miles"
    raise ValidationError({"interval_miles": [message + "."]})


def _fetch_weather(calcs: list[RouteCalc]) -> Forecasts:
    all_etas = [t for c in calcs for t in c.etas]
    start, end = required_window(min(all_etas), max(all_etas))
    coords = [open_meteo.round_coord(p) for c in calcs for p in c.positions]
    return open_meteo.fetch_forecasts(coords, start, end)


def _checkpoint_json(
    checkpoint: sampling.Checkpoint,
    position: LatLon,
    moment: datetime,
    forecasts: Forecasts,
    load_lb: int,
) -> tuple[dict[str, Any], int]:
    wx = weather_at(forecasts[open_meteo.round_coord(position)], moment)
    assessment = risk.assess(wx.wind_mph, wx.rain_in_hr, wx.snow_in_hr, load_lb)
    payload = {
        "index": checkpoint.index,
        "mile": _round(checkpoint.mile, 1),
        "window_start_mile": _round(checkpoint.window_start_mile, 1),
        "window_end_mile": _round(checkpoint.window_end_mile, 1),
        "lat": _round(position[0], 5),
        "lon": _round(position[1], 5),
        "eta_utc": iso_z(moment),
        "timezone": _zone(*position),
        "is_destination": checkpoint.is_destination,
        "weather": {
            "wind_mph": _round(wx.wind_mph, 1),
            "gust_mph": _round(wx.gust_mph, 1),
            "rain_in_hr": _round(wx.rain_in_hr, 2),
            "snow_in_hr": _round(wx.snow_in_hr, 2),
            "temperature_f": _round(wx.temperature_f, 1),
            "weather_code": wx.weather_code,
            "description": describe_weather_code(wx.weather_code),
        },
        "risk": {
            "level": assessment.level,
            "level_index": assessment.level_index,
            "score": _round(assessment.score, 2),
            "factors": [
                {
                    "condition": f.condition,
                    "value": _round(f.value, 1 if f.condition == "wind" else 2),
                    "unit": f.unit,
                    "level": f.level,
                    "load_rule_applied": f.load_rule_applied,
                }
                for f in assessment.factors
            ],
            "drivers": [f.condition for f in assessment.drivers],
            "summary": assessment.summary,
        },
    }
    return payload, assessment.level_index


def _rest_stops_json(calc: RouteCalc, departure_utc: datetime) -> list[dict[str, Any]]:
    stops = []
    for index, stop in enumerate(calc.clock.stops):
        mile = eta.mile_at_drive_s(calc.cum_miles, calc.drive_s, stop.trigger_drive_s)
        lat, lon = geo.interpolate_along(calc.raw.shape, calc.cum_miles, mile)
        start = departure_utc + timedelta(seconds=calc.clock.stop_start_clock_s(index))
        stops.append(
            {
                "type": stop.kind,
                "label": "30-min break" if stop.kind == "break" else "10-hour rest",
                "mile": _round(mile, 1),
                "lat": _round(lat, 5),
                "lon": _round(lon, 5),
                "start_utc": iso_z(start),
                "end_utc": iso_z(start + timedelta(seconds=stop.duration_s)),
                "timezone": _zone(lat, lon),
            }
        )
    return stops


def _build_route(
    route_id: str, provider_rank: int, calc: RouteCalc, forecasts: Forecasts, req: PlanRequest
) -> tuple[dict[str, Any], recommend.RouteMetrics, list[LatLon]]:
    checkpoints_json = []
    levels = []
    for cp, pos, moment in zip(calc.checkpoints, calc.positions, calc.etas, strict=True):
        payload, level = _checkpoint_json(cp, pos, moment, forecasts, req.load_weight_lb)
        checkpoints_json.append(payload)
        levels.append(level)
    summary = risk.summarize_route(levels, [cp.window_miles for cp in calc.checkpoints])
    trip_time_s = (calc.etas[-1] - req.departure_utc).total_seconds()
    importance = geo.rank_vertices(calc.raw.shape)
    display = geo.select_vertices(calc.raw.shape, importance, DISPLAY_MAX_VERTICES)
    corridor_line = geo.select_vertices(calc.raw.shape, importance, CORRIDOR_MAX_VERTICES)
    track = eta.build_track(calc.raw.shape, calc.cum_miles, calc.drive_s, calc.clock)
    name = naming.route_name(calc.raw.maneuvers)
    metrics = recommend.RouteMetrics(
        route_id=route_id,
        name=name,
        provider_rank=provider_rank,
        no_travel_miles=summary.miles_by_level["no_travel"],
        severe_miles=summary.miles_by_level["severe"],
        high_miles=summary.miles_by_level["high"],
        average_risk=summary.average_risk,
        trip_time_s=trip_time_s,
    )
    payload = {
        "id": route_id,
        "name": name,
        "provider_rank": provider_rank,
        "rank": 0,
        "is_recommended": False,
        "distance_miles": _round(calc.raw.distance_miles, 1),
        "drive_time_s": round_seconds(calc.raw.drive_time_s),
        "trip_time_s": round_seconds(trip_time_s),
        "departure_utc": iso_z(req.departure_utc),
        "arrival_utc": iso_z(calc.etas[-1]),
        "arrival_timezone": checkpoints_json[-1]["timezone"],
        "flags": {
            "has_toll": calc.raw.has_toll,
            "has_highway": calc.raw.has_highway,
            "has_ferry": calc.raw.has_ferry,
        },
        "geometry": {"type": "LineString", "coordinates": _lonlat(display)},
        "checkpoints": checkpoints_json,
        "rest_stops": _rest_stops_json(calc, req.departure_utc),
        "track": {"step_s": eta.TRACK_STEP_S, "points": _lonlat(track)},
        "risk_summary": {
            "miles_by_level": {k: _round(v, 1) for k, v in summary.miles_by_level.items()},
            "average_risk": _round(summary.average_risk, 3),
            "max_level": summary.max_level,
            "has_no_travel": summary.has_no_travel,
        },
    }
    return payload, metrics, corridor_line


def _corridor_bounds(routes: list[RawRoute]) -> dict[str, float]:
    lats = [lat for r in routes for lat, _ in r.shape]
    lons = [lon for r in routes for _, lon in r.shape]
    return {
        "west": math.floor(min(lons) * 100) / 100,
        "south": math.floor(min(lats) * 100) / 100,
        "east": math.ceil(max(lons) * 100) / 100,
        "north": math.ceil(max(lats) * 100) / 100,
    }


def _place_json(place: Place) -> dict[str, Any]:
    return {"lat": place.lat, "lon": place.lon, "label": place.label, "timezone": place.timezone}


def plan_trip(req: PlanRequest) -> dict[str, Any]:
    gross_weight_lb = settings.TRUCK_TARE_LB + req.load_weight_lb
    raw_routes = valhalla.fetch_routes(
        (req.origin.lat, req.origin.lon),
        (req.destination.lat, req.destination.lon),
        gross_weight_lb,
    )[: len(ROUTE_IDS)]
    calcs = [_calc_route(raw, req) for raw in raw_routes]
    _check_weather_budget(calcs, req)
    forecasts = _fetch_weather(calcs)

    built = [
        _build_route(ROUTE_IDS[rank], rank, calc, forecasts, req) for rank, calc in enumerate(calcs)
    ]
    routes = [route for route, _, _ in built]
    rec = recommend.recommend([metrics for _, metrics, _ in built])
    for route in routes:
        route["rank"] = rec.ranks[route["id"]]
        route["is_recommended"] = route["id"] == rec.route_id

    return {
        "inputs": {
            "origin": _place_json(req.origin),
            "destination": _place_json(req.destination),
            "departure_local": req.departure_local,
            "departure_utc": iso_z(req.departure_utc),
            "load_weight_lb": req.load_weight_lb,
            "gross_weight_lb": gross_weight_lb,
            "interval_miles": req.interval_miles,
            "apply_hos": req.apply_hos,
        },
        "routes": routes,
        "recommendation": {
            "route_id": rec.route_id,
            "headline": rec.headline,
            "comparisons": [
                {"route_id": c.route_id, "decided_by": c.decided_by, "detail": c.detail}
                for c in rec.comparisons
            ],
            "advisory": rec.advisory,
            "advisory_message": rec.advisory_message,
        },
        "corridor": {
            "bounds": _corridor_bounds(raw_routes),
            "lines": [_lonlat(line) for _, _, line in built],
        },
        "heatmap_start_utc": iso_z(floor_hour(req.departure_utc)),
        "meta": {
            "routing_provider": "valhalla",
            "weather_provider": "open-meteo",
            "routes_requested": ROUTES_REQUESTED,
            "routes_returned": len(routes),
            "generated_at": iso_z(datetime.now(UTC)),
        },
    }

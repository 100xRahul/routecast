"""Plan orchestration: providers → domain → API-shaped dict (SPEC §3–§9, API.md /plan)."""

from __future__ import annotations

import math
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from django.conf import settings

from planner.domain import eta, geo, naming, recommend, risk, sampling
from planner.domain.models import HourlyForecast, LatLon, RawRoute
from planner.domain.timeutil import floor_hour, iso_z
from planner.domain.weather_at import required_window, weather_at
from planner.domain.wmo import describe_weather_code
from planner.providers import open_meteo, valhalla
from planner.providers.errors import UnexpectedPayload
from planner.services.timezones import timezone_at

DISPLAY_MAX_VERTICES = 3000  # API.md notes
CORRIDOR_MAX_VERTICES = 200
ROUTE_IDS = "ABC"


@dataclass(frozen=True, slots=True)
class Place:
    lat: float
    lon: float
    label: str
    timezone: str


@dataclass(frozen=True, slots=True)
class PlanRequest:
    """Validated input to :func:`plan_trip` (SPEC §2)."""

    origin: Place
    destination: Place
    departure_local: str
    departure_utc: datetime
    load_weight_lb: int
    interval_miles: int
    apply_hos: bool


@dataclass(slots=True)
class _RouteCalc:
    """Everything derived from one provider route before weather is applied."""

    raw: RawRoute
    cum_miles: list[float]
    drive_s: list[float]
    clock: eta.Clock
    checkpoints: list[sampling.Checkpoint]
    positions: list[LatLon]
    etas: list[datetime]


def _r(value: float, digits: int) -> float:
    return round(value, digits) + 0.0  # + 0.0 normalises -0.0


def _lonlat(points: list[LatLon]) -> list[list[float]]:
    return [[round(lon, 5), round(lat, 5)] for lat, lon in points]


def _calc_route(raw: RawRoute, req: PlanRequest) -> _RouteCalc:
    cum = geo.cumulative_miles(raw.shape, raw.distance_miles)
    drive = eta.drive_time_profile(cum, raw.maneuvers, raw.drive_time_s)
    stops = eta.plan_stops(drive[-1], req.apply_hos)
    clock = eta.Clock(stops)
    cps = sampling.build_checkpoints(raw.distance_miles, req.interval_miles)
    positions = [geo.interpolate_along(raw.shape, cum, cp.mile) for cp in cps]
    etas = [
        req.departure_utc
        + timedelta(seconds=clock.clock_s(eta.drive_s_at_mile(cum, drive, cp.mile)))
        for cp in cps
    ]
    return _RouteCalc(raw, cum, drive, clock, cps, positions, etas)


def _timezone_or_error(lat: float, lon: float) -> str:
    zone = timezone_at(lat, lon)
    if zone is None:
        raise UnexpectedPayload(
            "routing", "A route point has no time zone.", detail=f"no tz at {lat},{lon}"
        )
    return zone


def _fetch_weather(
    calcs: list[_RouteCalc],
) -> dict[open_meteo.RoundedCoord, HourlyForecast]:
    all_etas = [t for c in calcs for t in c.etas]
    start, end = required_window(min(all_etas), max(all_etas))
    coords = [open_meteo.round_coord(p) for c in calcs for p in c.positions]
    return open_meteo.fetch_forecasts(coords, start, end)


def _checkpoint_json(
    cp: sampling.Checkpoint,
    pos: LatLon,
    moment: datetime,
    forecasts: dict[open_meteo.RoundedCoord, HourlyForecast],
    load_lb: int,
) -> tuple[dict[str, Any], int]:
    wx = weather_at(forecasts[open_meteo.round_coord(pos)], moment)
    ra = risk.assess(wx.wind_mph, wx.rain_in_hr, wx.snow_in_hr, load_lb)
    data = {
        "index": cp.index,
        "mile": _r(cp.mile, 1),
        "window_start_mile": _r(cp.window_start_mile, 1),
        "window_end_mile": _r(cp.window_end_mile, 1),
        "lat": _r(pos[0], 5),
        "lon": _r(pos[1], 5),
        "eta_utc": iso_z(moment),
        "timezone": _timezone_or_error(*pos),
        "is_destination": cp.is_destination,
        "weather": {
            "wind_mph": _r(wx.wind_mph, 1),
            "gust_mph": _r(wx.gust_mph, 1),
            "rain_in_hr": _r(wx.rain_in_hr, 2),
            "snow_in_hr": _r(wx.snow_in_hr, 2),
            "temperature_f": _r(wx.temperature_f, 1),
            "weather_code": wx.weather_code,
            "description": describe_weather_code(wx.weather_code),
        },
        "risk": {
            "level": ra.level,
            "level_index": ra.level_index,
            "score": _r(ra.score, 2),
            "factors": [
                {
                    "condition": f.condition,
                    "value": _r(f.value, 2 if f.condition != "wind" else 1),
                    "unit": f.unit,
                    "level": f.level,
                    "load_rule_applied": f.load_rule_applied,
                }
                for f in ra.factors
            ],
            "drivers": [f.condition for f in ra.drivers],
            "summary": ra.summary,
        },
    }
    return data, ra.level_index


def _rest_stops_json(calc: _RouteCalc, req: PlanRequest) -> list[dict[str, Any]]:
    stops = []
    for i, stop in enumerate(calc.clock.stops):
        mile = eta.mile_at_drive_s(calc.cum_miles, calc.drive_s, stop.trigger_drive_s)
        lat, lon = geo.interpolate_along(calc.raw.shape, calc.cum_miles, mile)
        start = req.departure_utc + timedelta(seconds=calc.clock.stop_start_clock_s(i))
        stops.append(
            {
                "type": stop.kind,
                "label": "30-min break" if stop.kind == "break" else "10-hour rest",
                "mile": _r(mile, 1),
                "lat": _r(lat, 5),
                "lon": _r(lon, 5),
                "start_utc": iso_z(start),
                "end_utc": iso_z(start + timedelta(seconds=stop.duration_s)),
                "timezone": _timezone_or_error(lat, lon),
            }
        )
    return stops


def plan_trip(req: PlanRequest) -> dict[str, Any]:
    """Build the full ``/api/plan`` response for a validated request."""
    gross_weight_lb = settings.TRUCK_TARE_LB + req.load_weight_lb
    raw_routes = valhalla.fetch_routes(
        (req.origin.lat, req.origin.lon),
        (req.destination.lat, req.destination.lon),
        gross_weight_lb,
    )[: len(ROUTE_IDS)]
    calcs = [_calc_route(raw, req) for raw in raw_routes]
    forecasts = _fetch_weather(calcs)

    route_dicts: list[dict[str, Any]] = []
    metrics: list[recommend.RouteMetrics] = []
    all_lines: list[list[LatLon]] = []
    for rank0, calc in enumerate(calcs):
        route_id = ROUTE_IDS[rank0]
        checkpoints_json: list[dict[str, Any]] = []
        levels: list[int] = []
        for cp, pos, moment in zip(calc.checkpoints, calc.positions, calc.etas, strict=True):
            cp_json, level = _checkpoint_json(cp, pos, moment, forecasts, req.load_weight_lb)
            checkpoints_json.append(cp_json)
            levels.append(level)
        summary = risk.summarize_route(levels, [cp.window_miles for cp in calc.checkpoints])
        arrival = calc.etas[-1]
        trip_time_s = (arrival - req.departure_utc).total_seconds()
        importance = geo.rank_vertices(calc.raw.shape)
        display = geo.select_vertices(calc.raw.shape, importance, DISPLAY_MAX_VERTICES)
        all_lines.append(geo.select_vertices(calc.raw.shape, importance, CORRIDOR_MAX_VERTICES))
        track = eta.build_track(calc.raw.shape, calc.cum_miles, calc.drive_s, calc.clock)
        name = naming.route_name(calc.raw.maneuvers)
        metrics.append(
            recommend.RouteMetrics(
                route_id=route_id,
                name=name,
                provider_rank=rank0,
                no_travel_miles=summary.miles_by_level["no_travel"],
                severe_miles=summary.miles_by_level["severe"],
                high_miles=summary.miles_by_level["high"],
                average_risk=summary.average_risk,
                trip_time_s=trip_time_s,
            )
        )
        route_dicts.append(
            {
                "id": route_id,
                "name": name,
                "provider_rank": rank0,
                "rank": 0,  # filled after recommendation
                "is_recommended": False,
                "distance_miles": _r(calc.raw.distance_miles, 1),
                "drive_time_s": round(calc.raw.drive_time_s),
                "trip_time_s": round(trip_time_s),
                "departure_utc": iso_z(req.departure_utc),
                "arrival_utc": iso_z(arrival),
                "arrival_timezone": checkpoints_json[-1]["timezone"],
                "flags": {
                    "has_toll": calc.raw.has_toll,
                    "has_highway": calc.raw.has_highway,
                    "has_ferry": calc.raw.has_ferry,
                },
                "geometry": {"type": "LineString", "coordinates": _lonlat(display)},
                "checkpoints": checkpoints_json,
                "rest_stops": _rest_stops_json(calc, req),
                "track": {"step_s": eta.TRACK_STEP_S, "points": _lonlat(track)},
                "risk_summary": {
                    "miles_by_level": {k: _r(v, 1) for k, v in summary.miles_by_level.items()},
                    "average_risk": _r(summary.average_risk, 3),
                    "max_level": summary.max_level,
                    "has_no_travel": summary.has_no_travel,
                },
            }
        )

    rec = recommend.recommend(metrics)
    for route in route_dicts:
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
        "routes": route_dicts,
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
            "lines": [_lonlat(line) for line in all_lines],
        },
        "heatmap_start_utc": iso_z(floor_hour(req.departure_utc)),
        "meta": {
            "routing_provider": "valhalla",
            "weather_provider": "open-meteo",
            "routes_requested": 3,
            "routes_returned": len(route_dicts),
            "generated_at": iso_z(datetime.now(UTC)),
        },
    }


def _place_json(place: Place) -> dict[str, Any]:
    return {"lat": place.lat, "lon": place.lon, "label": place.label, "timezone": place.timezone}


def _corridor_bounds(routes: list[RawRoute]) -> dict[str, float]:
    """Bounding box of every route, rounded outward to 0.01° (API.md ``corridor.bounds``)."""
    lats = [lat for r in routes for lat, _ in r.shape]
    lons = [lon for r in routes for _, lon in r.shape]
    return {
        "west": math.floor(min(lons) * 100) / 100,
        "south": math.floor(min(lats) * 100) / 100,
        "east": math.ceil(max(lons) * 100) / 100,
        "north": math.ceil(max(lats) * 100) / 100,
    }

from __future__ import annotations

from typing import Any

from django.conf import settings
from django.core.cache import cache

from planner.domain.models import LatLon, Maneuver, RawRoute

from .errors import NoRouteFoundError, TripTooLongError, UnexpectedPayloadError
from .http import request_json

CACHE_TTL_S = 3600
LB_PER_METRIC_TON = 2204.62
ALTERNATES = 2
HTTP_BAD_REQUEST = 400
NO_ROUTE_ERROR_CODES = {170, 171, 442, 443}
TRIP_TOO_LONG_ERROR_CODE = 154
POLYLINE_PRECISION = 1e6
POLYLINE_CHUNK_MASK = 0x1F
POLYLINE_CONTINUE_BIT = 0x20
POLYLINE_OFFSET = 63
MIN_SHAPE_POINTS = 2


def decode_polyline6(encoded: str) -> list[LatLon]:
    coords: list[LatLon] = []
    index = lat = lon = 0
    while index < len(encoded):
        deltas = []
        for _ in range(2):
            shift = value = 0
            while True:
                byte = ord(encoded[index]) - POLYLINE_OFFSET
                index += 1
                value |= (byte & POLYLINE_CHUNK_MASK) << shift
                shift += 5
                if byte < POLYLINE_CONTINUE_BIT:
                    break
            deltas.append(~(value >> 1) if value & 1 else value >> 1)
        lat += deltas[0]
        lon += deltas[1]
        coords.append((lat / POLYLINE_PRECISION, lon / POLYLINE_PRECISION))
    return coords


def gross_weight_metric_tons(gross_weight_lb: float) -> float:
    """SPEC §2."""
    return round(gross_weight_lb / LB_PER_METRIC_TON, 2)


def _parse_maneuver(raw: dict[str, Any]) -> Maneuver:
    names = raw.get("street_names") or []
    return Maneuver(
        begin_shape_index=int(raw["begin_shape_index"]),
        end_shape_index=int(raw["end_shape_index"]),
        time_s=float(raw["time"]),
        length_miles=float(raw["length"]),
        street_name=names[0] if names else None,
    )


def _parse_leg(trip: dict[str, Any]) -> dict[str, Any]:
    (leg,) = trip["legs"]
    return leg  # type: ignore[no-any-return]  # untyped JSON


def parse_trip(trip: dict[str, Any]) -> RawRoute:
    try:
        leg = _parse_leg(trip)
        shape = decode_polyline6(leg["shape"])
        summary = trip["summary"]
        route = RawRoute(
            shape=shape,
            maneuvers=[_parse_maneuver(m) for m in leg["maneuvers"]],
            distance_miles=float(summary["length"]),
            drive_time_s=float(summary["time"]),
            has_toll=bool(summary.get("has_toll", False)),
            has_highway=bool(summary.get("has_highway", False)),
            has_ferry=bool(summary.get("has_ferry", False)),
        )
    except (KeyError, TypeError, ValueError, IndexError) as exc:
        raise UnexpectedPayloadError("routing", repr(exc)) from exc
    if len(route.shape) < MIN_SHAPE_POINTS:
        raise UnexpectedPayloadError("routing", "shape has fewer than 2 points")
    return route


def parse_response(payload: dict[str, Any]) -> list[RawRoute]:
    try:
        trips = [payload["trip"], *(alt["trip"] for alt in payload.get("alternates") or [])]
    except (KeyError, TypeError) as exc:
        raise UnexpectedPayloadError("routing", repr(exc)) from exc
    return [parse_trip(trip) for trip in trips]


def fetch_routes(origin: LatLon, destination: LatLon, gross_weight_lb: float) -> list[RawRoute]:
    """SPEC §3: primary route plus alternates, cached for 1 h (SPEC §11)."""
    key = (
        f"valhalla:{origin[0]:.5f},{origin[1]:.5f}:"
        f"{destination[0]:.5f},{destination[1]:.5f}:{round(gross_weight_lb)}"
    )
    cached: list[RawRoute] | None = cache.get(key)
    if cached is not None:
        return cached
    body = {
        "locations": [
            {"lat": origin[0], "lon": origin[1], "type": "break"},
            {"lat": destination[0], "lon": destination[1], "type": "break"},
        ],
        "costing": "truck",
        "costing_options": {"truck": {"weight": gross_weight_metric_tons(gross_weight_lb)}},
        "alternates": ALTERNATES,
        "units": "miles",
        "directions_type": "instructions",
        "language": "en-US",
    }
    status, payload = request_json(
        "routing",
        "POST",
        f"{settings.VALHALLA_URL}/route",
        json=body,
        accept_statuses=(HTTP_BAD_REQUEST,),
    )
    if status == HTTP_BAD_REQUEST:
        if payload.get("error_code") == TRIP_TOO_LONG_ERROR_CODE:
            raise TripTooLongError(str(payload.get("error")))
        if payload.get("error_code") in NO_ROUTE_ERROR_CODES:
            raise NoRouteFoundError(str(payload.get("error")))
        raise UnexpectedPayloadError("routing", str(payload)[:300])
    routes = parse_response(payload)
    cache.set(key, routes, CACHE_TTL_S)
    return routes

"""Valhalla routing provider (SPEC §1, §3)."""

from __future__ import annotations

from typing import Any

from django.conf import settings
from django.core.cache import cache

from planner.domain.models import LatLon, Maneuver, RawRoute

from .errors import NoRouteFound, UnexpectedPayload
from .http import request_json

CACHE_TTL_S = 3600  # SPEC §11
LB_PER_METRIC_TON = 2204.62
# Valhalla error codes meaning "no path / no road near a point".
_NO_ROUTE_ERROR_CODES = {170, 171, 442, 443}


def decode_polyline6(encoded: str) -> list[LatLon]:
    """Decode a Valhalla/Google polyline with 6 decimal places into (lat, lon) pairs."""
    coords: list[LatLon] = []
    index = lat = lon = 0
    while index < len(encoded):
        for axis in (0, 1):
            shift = result = 0
            while True:
                byte = ord(encoded[index]) - 63
                index += 1
                result |= (byte & 0x1F) << shift
                shift += 5
                if byte < 0x20:
                    break
            delta = ~(result >> 1) if result & 1 else result >> 1
            if axis == 0:
                lat += delta
            else:
                lon += delta
        coords.append((lat / 1e6, lon / 1e6))
    return coords


def gross_weight_metric_tons(gross_weight_lb: float) -> float:
    """SPEC §2: gross lb ÷ 2204.62, rounded to 2 dp."""
    return round(gross_weight_lb / LB_PER_METRIC_TON, 2)


def parse_trip(trip: dict[str, Any]) -> RawRoute:
    """Turn one Valhalla ``trip`` object into a :class:`RawRoute`."""
    try:
        legs = trip["legs"]
        if len(legs) != 1:
            raise UnexpectedPayload(
                "routing", "The routing service returned an unexpected route.", detail="legs != 1"
            )
        leg = legs[0]
        shape = decode_polyline6(leg["shape"])
        maneuvers = []
        for m in leg["maneuvers"]:
            names = m.get("street_names") or []
            maneuvers.append(
                Maneuver(
                    begin_shape_index=int(m["begin_shape_index"]),
                    end_shape_index=int(m["end_shape_index"]),
                    time_s=float(m["time"]),
                    length_miles=float(m["length"]),
                    street_name=names[0] if names else None,
                )
            )
        summary = trip["summary"]
        if len(shape) < 2:
            raise ValueError("shape has fewer than 2 points")
        return RawRoute(
            shape=shape,
            maneuvers=maneuvers,
            distance_miles=float(summary["length"]),
            drive_time_s=float(summary["time"]),
            has_toll=bool(summary.get("has_toll", False)),
            has_highway=bool(summary.get("has_highway", False)),
            has_ferry=bool(summary.get("has_ferry", False)),
        )
    except UnexpectedPayload:
        raise
    except (KeyError, TypeError, ValueError, IndexError) as exc:
        raise UnexpectedPayload(
            "routing", "The routing service returned an unexpected response.", detail=repr(exc)
        ) from exc


def parse_response(payload: dict[str, Any]) -> list[RawRoute]:
    """Primary + alternates, in Valhalla order."""
    try:
        trips = [payload["trip"], *(alt["trip"] for alt in payload.get("alternates") or [])]
    except (KeyError, TypeError) as exc:
        raise UnexpectedPayload(
            "routing", "The routing service returned an unexpected response.", detail=repr(exc)
        ) from exc
    return [parse_trip(t) for t in trips]


def fetch_routes(origin: LatLon, destination: LatLon, gross_weight_lb: float) -> list[RawRoute]:
    """Truck routes (primary + up to 2 alternates) between two points (SPEC §3). Cached 1 h."""
    key = (
        f"valhalla:{origin[0]:.5f},{origin[1]:.5f}:{destination[0]:.5f},{destination[1]:.5f}:"
        f"{round(gross_weight_lb)}"
    )
    cached = cache.get(key)
    if cached is not None:
        return cached
    body = {
        "locations": [
            {"lat": origin[0], "lon": origin[1], "type": "break"},
            {"lat": destination[0], "lon": destination[1], "type": "break"},
        ],
        "costing": "truck",
        "costing_options": {"truck": {"weight": gross_weight_metric_tons(gross_weight_lb)}},
        "alternates": 2,
        "units": "miles",
        "directions_type": "instructions",
        "language": "en-US",
    }
    status, payload = request_json(
        "routing", "POST", f"{settings.VALHALLA_URL}/route", json=body, accept_statuses=(400,)
    )
    if status == 400:
        code = payload.get("error_code") if isinstance(payload, dict) else None
        if code in _NO_ROUTE_ERROR_CODES:
            raise NoRouteFound(detail=str(payload.get("error")))
        raise UnexpectedPayload(
            "routing",
            "The routing service rejected the request.",
            detail=str(payload)[:300],
        )
    routes = parse_response(payload)
    cache.set(key, routes, CACHE_TTL_S)
    return routes

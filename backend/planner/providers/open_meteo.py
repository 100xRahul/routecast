from __future__ import annotations

import math
from collections.abc import Iterable, Sequence
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from typing import Any, NoReturn

from django.conf import settings
from django.core.cache import cache

from planner.domain.models import HourlyForecast, LatLon

from .errors import UnexpectedPayloadError
from .http import request_json

CACHE_TTL_S = 30 * 60
COORD_STEP_DEG = 0.05
MAX_LOCATIONS_PER_REQUEST = 100
MAX_CONCURRENT_REQUESTS = 4
HOURLY_VARS = (
    "wind_speed_10m",
    "wind_gusts_10m",
    "rain",
    "showers",
    "snowfall",
    "temperature_2m",
    "weather_code",
)
EXPECTED_UNITS = {
    "wind_speed_10m": "mp/h",
    "wind_gusts_10m": "mp/h",
    "rain": "inch",
    "showers": "inch",
    "snowfall": "inch",
    "temperature_2m": "°F",
}
TIME_FORMAT = "%Y-%m-%dT%H:%M"
HOUR = timedelta(hours=1)

RoundedCoord = tuple[float, float]


def round_coord(point: LatLon) -> RoundedCoord:
    """SPEC §6: snap to the 0.05 degree forecast grid."""
    return (
        round(round(point[0] / COORD_STEP_DEG) * COORD_STEP_DEG, 2),
        round(round(point[1] / COORD_STEP_DEG) * COORD_STEP_DEG, 2),
    )


def _cache_key(coord: RoundedCoord, start: datetime, end: datetime) -> str:
    window = f"{start.strftime(TIME_FORMAT)}:{end.strftime(TIME_FORMAT)}"
    return f"om:{coord[0]:.2f},{coord[1]:.2f}:{window}"


def _fail(detail: str) -> NoReturn:
    raise UnexpectedPayloadError("weather", detail)


def _numbers(values: Any, length: int, name: str) -> list[float]:
    if not isinstance(values, list) or len(values) != length:
        _fail(f"{name} is not a list of {length} values")
    numbers = []
    for value in values:
        if (
            isinstance(value, bool)
            or not isinstance(value, int | float)
            or not math.isfinite(value)
        ):
            _fail(f"{name} has a missing or non-numeric value")
        numbers.append(float(value))
    return numbers


def parse_location(entry: Any, start: datetime, end: datetime) -> HourlyForecast:
    """SPEC §6: assert units, time axis and completeness; never convert or fill."""
    try:
        units, hourly = entry["hourly_units"], entry["hourly"]
        if not isinstance(units, dict) or not isinstance(hourly, dict):
            _fail("hourly_units and hourly must be objects")
        for var, expected in EXPECTED_UNITS.items():
            if units.get(var) != expected:
                _fail(f"unit for {var} is {units.get(var)!r}, expected {expected!r}")
        times = [datetime.strptime(t, TIME_FORMAT).replace(tzinfo=UTC) for t in hourly["time"]]
        if len(times) != int((end - start) / HOUR) + 1 or times[0] != start or times[-1] != end:
            _fail("time axis does not match the requested window")
        series = {var: _numbers(hourly[var], len(times), var) for var in HOURLY_VARS}
    except (KeyError, TypeError, ValueError, AttributeError, IndexError) as exc:
        raise UnexpectedPayloadError("weather", repr(exc)) from exc
    return HourlyForecast(
        start=start,
        wind_mph=series["wind_speed_10m"],
        gust_mph=series["wind_gusts_10m"],
        rain_in=series["rain"],
        showers_in=series["showers"],
        snow_in=series["snowfall"],
        temperature_f=series["temperature_2m"],
        weather_code=[int(v) for v in series["weather_code"]],
    )


def _fetch_batch(
    batch: Sequence[RoundedCoord], start: datetime, end: datetime
) -> dict[RoundedCoord, HourlyForecast]:
    params: dict[str, Any] = {
        "latitude": ",".join(f"{lat:.2f}" for lat, _ in batch),
        "longitude": ",".join(f"{lon:.2f}" for _, lon in batch),
        "hourly": ",".join(HOURLY_VARS),
        "wind_speed_unit": "mph",
        "precipitation_unit": "inch",
        "temperature_unit": "fahrenheit",
        "timezone": "GMT",
        "start_hour": start.strftime(TIME_FORMAT),
        "end_hour": end.strftime(TIME_FORMAT),
    }
    if settings.OPEN_METEO_API_KEY:
        params["apikey"] = settings.OPEN_METEO_API_KEY
    _, payload = request_json("weather", "GET", settings.OPEN_METEO_URL, params=params)
    entries = payload if isinstance(payload, list) else [payload]
    if len(entries) != len(batch):
        _fail(f"expected {len(batch)} locations, got {len(entries)}")
    return {c: parse_location(e, start, end) for c, e in zip(batch, entries, strict=True)}


def fetch_forecasts(
    coords: Iterable[RoundedCoord], start: datetime, end: datetime
) -> dict[RoundedCoord, HourlyForecast]:
    """SPEC §6, §11: cached per coordinate and window; misses batched and fetched in parallel."""
    unique = list(dict.fromkeys(coords))
    cached: dict[str, HourlyForecast] = cache.get_many([_cache_key(c, start, end) for c in unique])
    found = {
        c: cached[_cache_key(c, start, end)] for c in unique if _cache_key(c, start, end) in cached
    }
    missing = [c for c in unique if c not in found]
    batches = [
        missing[i : i + MAX_LOCATIONS_PER_REQUEST]
        for i in range(0, len(missing), MAX_LOCATIONS_PER_REQUEST)
    ]
    if batches:
        with ThreadPoolExecutor(max_workers=min(MAX_CONCURRENT_REQUESTS, len(batches))) as pool:
            fresh = {
                c: f
                for part in pool.map(lambda b: _fetch_batch(b, start, end), batches)
                for c, f in part.items()
            }
        cache.set_many({_cache_key(c, start, end): f for c, f in fresh.items()}, CACHE_TTL_S)
        found.update(fresh)
    return found

"""Open-Meteo hourly forecast provider (SPEC §1, §6, §11)."""

from __future__ import annotations

import logging
from collections.abc import Iterable, Sequence
from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta
from typing import Any

from django.conf import settings
from django.core.cache import cache

from planner.domain.models import HourlyForecast, LatLon

from .errors import UnexpectedPayload
from .http import request_json

logger = logging.getLogger("planner.open_meteo")

CACHE_TTL_S = 30 * 60  # SPEC §11
COORD_STEP_DEG = 0.05  # SPEC §6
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
_TIME_FORMAT = "%Y-%m-%dT%H:%M"

RoundedCoord = tuple[float, float]


def round_coord(point: LatLon) -> RoundedCoord:
    """Snap a (lat, lon) to the 0.05° forecast grid (SPEC §6)."""
    return (
        round(round(point[0] / COORD_STEP_DEG) * COORD_STEP_DEG, 2),
        round(round(point[1] / COORD_STEP_DEG) * COORD_STEP_DEG, 2),
    )


def _cache_key(coord: RoundedCoord, start: datetime, end: datetime) -> str:
    window = f"{start.strftime(_TIME_FORMAT)}:{end.strftime(_TIME_FORMAT)}"
    return f"om:{coord[0]:.2f},{coord[1]:.2f}:{window}"


def parse_location(entry: dict[str, Any], start: datetime, end: datetime) -> HourlyForecast:
    """Validate units/time axis/nulls of one location block and build a forecast (SPEC §6)."""

    def bad(detail: str) -> UnexpectedPayload:
        return UnexpectedPayload(
            "weather", "The weather service returned an unexpected response.", detail=detail
        )

    try:
        units = entry["hourly_units"]
        hourly = entry["hourly"]
        for var, expected in EXPECTED_UNITS.items():
            if units.get(var) != expected:
                raise bad(f"unit for {var} is {units.get(var)!r}, expected {expected!r}")
        times = [datetime.strptime(t, _TIME_FORMAT).replace(tzinfo=UTC) for t in hourly["time"]]
        expected_len = int((end - start) / timedelta(hours=1)) + 1
        if len(times) != expected_len or times[0] != start or times[-1] != end:
            raise bad(f"time axis {len(times)} steps does not match requested window")
        series = {var: hourly[var] for var in HOURLY_VARS}
    except (KeyError, TypeError, ValueError, AttributeError) as exc:
        raise bad(repr(exc)) from exc
    for var, values in series.items():
        if len(values) != len(times) or any(v is None for v in values):
            raise bad(f"{var} has missing values in the requested window")
    return HourlyForecast(
        start=start,
        wind_mph=[float(v) for v in series["wind_speed_10m"]],
        gust_mph=[float(v) for v in series["wind_gusts_10m"]],
        rain_in=[float(v) for v in series["rain"]],
        showers_in=[float(v) for v in series["showers"]],
        snow_in=[float(v) for v in series["snowfall"]],
        temperature_f=[float(v) for v in series["temperature_2m"]],
        weather_code=[int(v) for v in series["weather_code"]],
    )


def _fetch_batch(
    batch: Sequence[RoundedCoord], start: datetime, end: datetime
) -> dict[RoundedCoord, HourlyForecast]:
    params: dict[str, Any] = {
        "latitude": ",".join(f"{c[0]:.2f}" for c in batch),
        "longitude": ",".join(f"{c[1]:.2f}" for c in batch),
        "hourly": ",".join(HOURLY_VARS),
        "wind_speed_unit": "mph",
        "precipitation_unit": "inch",
        "temperature_unit": "fahrenheit",
        "timezone": "GMT",
        "start_hour": start.strftime(_TIME_FORMAT),
        "end_hour": end.strftime(_TIME_FORMAT),
    }
    if settings.OPEN_METEO_API_KEY:
        params["apikey"] = settings.OPEN_METEO_API_KEY
    _, payload = request_json("weather", "GET", settings.OPEN_METEO_URL, params=params)
    entries = payload if isinstance(payload, list) else [payload]  # single location → object
    if len(entries) != len(batch):
        raise UnexpectedPayload(
            "weather",
            "The weather service returned an unexpected response.",
            detail=f"expected {len(batch)} locations, got {len(entries)}",
        )
    return {
        coord: parse_location(entry, start, end)
        for coord, entry in zip(batch, entries, strict=True)
    }


def fetch_forecasts(
    coords: Iterable[RoundedCoord], start: datetime, end: datetime
) -> dict[RoundedCoord, HourlyForecast]:
    """Hourly forecasts for rounded, de-duplicated coordinates over ``[start, end]`` (UTC hours).

    Cached 30 min per coordinate+window; misses are batched ≤ 100 locations per request and
    fetched with ≤ 4 requests in flight (SPEC §6, §11).
    """
    unique = list(dict.fromkeys(coords))
    result: dict[RoundedCoord, HourlyForecast] = {}
    missing: list[RoundedCoord] = []
    cached = cache.get_many([_cache_key(c, start, end) for c in unique])
    for coord in unique:
        hit = cached.get(_cache_key(coord, start, end))
        if hit is not None:
            result[coord] = hit
        else:
            missing.append(coord)
    if missing:
        batches = [
            missing[i : i + MAX_LOCATIONS_PER_REQUEST]
            for i in range(0, len(missing), MAX_LOCATIONS_PER_REQUEST)
        ]
        with ThreadPoolExecutor(max_workers=min(MAX_CONCURRENT_REQUESTS, len(batches))) as pool:
            fetched = list(pool.map(lambda b: _fetch_batch(b, start, end), batches))
        fresh: dict[RoundedCoord, HourlyForecast] = {}
        for part in fetched:
            fresh.update(part)
        cache.set_many({_cache_key(c, start, end): f for c, f in fresh.items()}, CACHE_TTL_S)
        result.update(fresh)
    return result

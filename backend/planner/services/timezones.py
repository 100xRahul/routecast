from __future__ import annotations

from functools import cache

from timezonefinder import TimezoneFinder

COORD_DECIMALS = 3


@cache
def _finder() -> TimezoneFinder:
    return TimezoneFinder()


@cache
def timezone_at(lat: float, lon: float) -> str | None:
    zone: str | None = _finder().timezone_at(
        lat=round(lat, COORD_DECIMALS), lng=round(lon, COORD_DECIMALS)
    )
    return zone

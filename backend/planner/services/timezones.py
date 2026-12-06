from __future__ import annotations

from functools import cache, lru_cache

from timezonefinder import TimezoneFinder


@cache
def _finder() -> TimezoneFinder:
    return TimezoneFinder()


@lru_cache(maxsize=8192)
def timezone_at(lat: float, lon: float) -> str | None:
    zone: str | None = _finder().timezone_at(lat=lat, lng=lon)
    return zone

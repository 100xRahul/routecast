"""IANA time zone lookup via timezonefinder (SPEC §1)."""

from __future__ import annotations

import threading
from functools import lru_cache

from timezonefinder import TimezoneFinder

_lock = threading.Lock()
_finder: TimezoneFinder | None = None


def _get_finder() -> TimezoneFinder:
    global _finder
    with _lock:
        if _finder is None:
            _finder = TimezoneFinder()
        return _finder


@lru_cache(maxsize=8192)
def timezone_at(lat: float, lon: float) -> str | None:
    """IANA zone name for a coordinate, or ``None`` when none applies (e.g. open ocean)."""
    return _get_finder().timezone_at(lat=round(lat, 3), lng=round(lon, 3))

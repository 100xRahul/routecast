from __future__ import annotations

import math
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

HALF_SECOND_US = 500_000
SECONDS_PER_MINUTE = 60


class NonexistentLocalTimeError(ValueError):
    pass


def local_to_utc(naive_local: datetime, zone_name: str) -> datetime:
    """SPEC §2: first occurrence for ambiguous times; DST-gap times raise."""
    zone = ZoneInfo(zone_name)
    utc = naive_local.replace(tzinfo=zone, fold=0).astimezone(UTC)
    if utc.astimezone(zone).replace(tzinfo=None) != naive_local:
        raise NonexistentLocalTimeError(zone_name)
    return utc


def round_seconds(seconds: float) -> int:
    """SPEC §5.1: the single rounding rule for serialised durations (half up)."""
    return math.floor(seconds + 0.5)


def round_minutes(seconds: float) -> int:
    """Whole minutes of the serialised `trip_time_s`, half up: the duration a client shows."""
    return (round_seconds(seconds) + SECONDS_PER_MINUTE // 2) // SECONDS_PER_MINUTE


def floor_hour(moment: datetime) -> datetime:
    return moment.astimezone(UTC).replace(minute=0, second=0, microsecond=0)


def iso_z(moment: datetime) -> str:
    rounded = moment.astimezone(UTC)
    if rounded.microsecond >= HALF_SECOND_US:
        rounded += timedelta(seconds=1)
    return rounded.replace(microsecond=0).strftime("%Y-%m-%dT%H:%M:%SZ")

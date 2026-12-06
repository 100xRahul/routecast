"""Wall-clock ↔ UTC conversion (SPEC §2 departure rules)."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo


class NonexistentLocalTime(ValueError):
    """The wall-clock time falls in a spring-forward DST gap."""


def local_to_utc(naive_local: datetime, zone_name: str) -> datetime:
    """Convert a naive wall-clock time at ``zone_name`` to aware UTC (SPEC §2).

    DST-ambiguous times resolve to the first occurrence (fold=0); non-existent times raise
    :class:`NonexistentLocalTime`.
    """
    zone = ZoneInfo(zone_name)
    local = naive_local.replace(tzinfo=zone, fold=0)
    utc = local.astimezone(UTC)
    if utc.astimezone(zone).replace(tzinfo=None) != naive_local:
        raise NonexistentLocalTime(f"{naive_local.isoformat()} does not exist in {zone_name}")
    return utc


def floor_hour(moment: datetime) -> datetime:
    """Truncate an aware datetime to the start of its UTC hour."""
    return moment.astimezone(UTC).replace(minute=0, second=0, microsecond=0)


def iso_z(moment: datetime) -> str:
    """ISO-8601 UTC with ``Z`` suffix, rounded to whole seconds."""
    rounded = moment.astimezone(UTC)
    if rounded.microsecond >= 500_000:
        rounded += timedelta(seconds=1)
    return rounded.replace(microsecond=0).strftime("%Y-%m-%dT%H:%M:%SZ")

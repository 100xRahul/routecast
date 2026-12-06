"""Route names from maneuver street names (SPEC §3)."""

from __future__ import annotations

import re
from collections.abc import Sequence

from .models import Maneuver

_DIRECTION_SUFFIX = re.compile(r"\s+(North|South|East|West)$", re.IGNORECASE)
_HIGHWAY = re.compile(r"^([A-Z]{1,3})[ -](\d{1,4}[A-Z]?)$")


def normalize_street_name(name: str) -> str:
    """``"I 70"`` → ``"I-70"``, ``"US 287 North"`` → ``"US-287"`` (§3)."""
    cleaned = _DIRECTION_SUFFIX.sub("", name.strip())
    m = _HIGHWAY.match(cleaned)
    return f"{m.group(1)}-{m.group(2)}" if m else cleaned


def route_name(maneuvers: Sequence[Maneuver]) -> str:
    """``via A & B`` from the two longest distinct normalised names; ``via local roads`` if none."""
    lengths: dict[str, float] = {}
    for m in maneuvers:
        if not m.street_name:
            continue
        name = normalize_street_name(m.street_name)
        if name:
            lengths[name] = lengths.get(name, 0.0) + m.length_miles
    if not lengths:
        return "via local roads"
    top = sorted(lengths, key=lambda n: (-lengths[n], n))[:2]
    return "via " + " & ".join(top)

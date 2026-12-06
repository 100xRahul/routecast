from __future__ import annotations

import re
from collections.abc import Sequence

from .models import Maneuver

ROUTE_NAME_PARTS = 2
DIRECTION_SUFFIX = re.compile(r"\s+(North|South|East|West)$", re.IGNORECASE)
HIGHWAY = re.compile(r"^([A-Z]{1,3})[ -](\d{1,4}[A-Z]?)$")


def normalize_street_name(name: str) -> str:
    """SPEC §3: "I 70" -> "I-70", trailing direction words dropped."""
    cleaned = DIRECTION_SUFFIX.sub("", name.strip())
    match = HIGHWAY.match(cleaned)
    return f"{match.group(1)}-{match.group(2)}" if match else cleaned


def route_name(maneuvers: Sequence[Maneuver]) -> str:
    """SPEC §3: the two longest distinct normalised street names."""
    lengths: dict[str, float] = {}
    for m in maneuvers:
        if m.street_name:
            name = normalize_street_name(m.street_name)
            lengths[name] = lengths.get(name, 0.0) + m.length_miles
    if not lengths:
        return "via local roads"
    top = sorted(lengths, key=lambda n: (-lengths[n], n))[:ROUTE_NAME_PARTS]
    return "via " + " & ".join(top)

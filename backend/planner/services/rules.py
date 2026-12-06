from __future__ import annotations

from typing import Any

from planner.domain import risk

CONDITION_EDGES = {
    "wind": ("mph", risk.WIND_SCORE_EDGES, False),
    "rain": ("in/hr", risk.RAIN_SCORE_EDGES, True),
    "snow": ("in/hr", risk.SNOW_SCORE_EDGES, True),
}


def _bands(
    edges: tuple[float, ...], *, severe_inclusive: bool, load_lb: int | None
) -> list[dict[str, Any]]:
    bands: list[dict[str, Any]] = []
    for base, lower in enumerate(edges):
        is_top = base == len(edges) - 1
        is_wind = edges is risk.WIND_SCORE_EDGES
        level = risk.apply_load_rules(base, load_lb) if is_wind and load_lb is not None else base
        band = {
            "level": risk.LEVELS[level],
            "from": lower,
            "to": None if is_top else edges[base + 1],
            "to_inclusive": severe_inclusive and base == risk.SEVERE,
            "load_rule": level != base,
        }
        if bands and bands[-1]["level"] == band["level"]:
            previous = bands[-1]
            previous.update(
                to=band["to"],
                to_inclusive=band["to_inclusive"],
                load_rule=previous["load_rule"] or band["load_rule"],
            )
        else:
            bands.append(band)
    return bands


def build_rules(load_lb: int | None) -> dict[str, Any]:
    return {
        "load_weight_lb": load_lb,
        "levels": list(risk.LEVELS),
        "conditions": {
            name: {
                "unit": unit,
                "bands": _bands(edges, severe_inclusive=inclusive, load_lb=load_lb),
            }
            for name, (unit, edges, inclusive) in CONDITION_EDGES.items()
        },
        "load_rules": [
            {
                "cargo_above_lb": cargo_above_lb,
                "wind_from_mph": risk.WIND_SCORE_EDGES[fires_on],
                "wind_to_mph": risk.WIND_SCORE_EDGES[fires_on + 1],
                "level": risk.LEVELS[raised_to],
                "applies": load_lb is not None and load_lb > cargo_above_lb,
            }
            for fires_on, cargo_above_lb, raised_to in risk.LOAD_RULES
        ],
    }

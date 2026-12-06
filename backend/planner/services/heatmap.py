from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from django.conf import settings

from planner.domain import heatmap_grid, risk
from planner.domain.models import HourlyForecast, LatLon
from planner.domain.timeutil import iso_z
from planner.providers import open_meteo

FRAMES = 49
RISK_SCALE = 10
RAIN_SCALE = 100
SNOW_SCALE = 100
COORD_DECIMALS = 5

LAYERS = (
    ("risk", "score", RISK_SCALE),
    ("wind_mph", "mph", 1),
    ("rain_in_hr", "in/hr", RAIN_SCALE),
    ("snow_in_hr", "in/hr", SNOW_SCALE),
)


@dataclass(frozen=True, slots=True)
class HeatmapRequest:
    bounds: heatmap_grid.Bounds
    lines: list[list[LatLon]]
    start_utc: datetime
    load_weight_lb: int


def _cell_frames(forecast: HourlyForecast, load_lb: int) -> list[list[int]]:
    """SPEC §10: frame k is instantaneous wind at index k, precipitation stamped k+1 (§6.1)."""
    frames: list[list[int]] = [[], [], [], []]
    for k in range(FRAMES):
        wind = forecast.wind_mph[k]
        rain = forecast.rain_in[k + 1] + forecast.showers_in[k + 1]
        snow = forecast.snow_in[k + 1]
        score = risk.risk_score(wind, rain, snow, load_lb)
        for layer, value in zip(
            frames,
            (score * RISK_SCALE, wind, rain * RAIN_SCALE, snow * SNOW_SCALE),
            strict=True,
        ):
            layer.append(round(value))
    return frames


def build_heatmap(req: HeatmapRequest) -> dict[str, Any]:
    grid = heatmap_grid.build_grid(req.bounds, req.lines, settings.HEATMAP_MAX_CELLS)
    rounded = [open_meteo.round_coord(c) for c in grid.centers]
    forecasts = open_meteo.fetch_forecasts(
        rounded, req.start_utc, req.start_utc + timedelta(hours=FRAMES)
    )
    per_cell = [_cell_frames(forecasts[c], req.load_weight_lb) for c in rounded]
    edge = grid.bounds
    return {
        "start_utc": iso_z(req.start_utc),
        "times_utc": [iso_z(req.start_utc + timedelta(hours=k)) for k in range(FRAMES)],
        "grid": {
            "projection": "EPSG:3857",
            "bounds": {
                "west": round(edge.west, COORD_DECIMALS),
                "south": round(edge.south, COORD_DECIMALS),
                "east": round(edge.east, COORD_DECIMALS),
                "north": round(edge.north, COORD_DECIMALS),
            },
            "cols": grid.cols,
            "rows": grid.rows,
            "cell_size_m": round(grid.cell_size_m, 1),
            "lons": [round(v, COORD_DECIMALS) for v in grid.lons],
            "lats": [round(v, COORD_DECIMALS) for v in grid.lats],
            "cells": grid.cells,
        },
        "layers": {
            name: {
                "scale": scale,
                "unit": unit,
                "values": [[cell[slot][k] for cell in per_cell] for k in range(FRAMES)],
            }
            for slot, (name, unit, scale) in enumerate(LAYERS)
        },
        "meta": {
            "cells": len(grid.cells),
            "frames": FRAMES,
            "generated_at": iso_z(datetime.now(UTC)),
        },
    }

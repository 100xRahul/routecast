"""Heatmap orchestration: corridor → grid → forecasts → quantised frames (SPEC §10, API.md)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from typing import Any

from django.conf import settings

from planner.domain import heatmap_grid, risk
from planner.domain.models import HourlyForecast, LatLon
from planner.domain.timeutil import iso_z
from planner.providers import open_meteo

FRAMES = 49  # +0 … +48 h
RISK_SCALE = 10
RAIN_SCALE = SNOW_SCALE = 100


@dataclass(frozen=True, slots=True)
class HeatmapRequest:
    bounds: heatmap_grid.Bounds
    lines: list[list[LatLon]]  # (lat, lon) vertices
    start_utc: datetime
    load_weight_lb: int


def _cell_frames(
    forecast: HourlyForecast, load_lb: int
) -> tuple[list[int], list[int], list[int], list[int]]:
    """Quantised per-frame (risk, wind, rain, snow) for one cell.

    Frame k is on the hour T0+k: instantaneous wind at index k, precipitation from the sample
    stamped T+1h — identical to SPEC §6.1 with f = 0.
    """
    risks, winds, rains, snows = [], [], [], []
    for k in range(FRAMES):
        wind = forecast.wind_mph[k]
        rain = forecast.rain_in[k + 1] + forecast.showers_in[k + 1]
        snow = forecast.snow_in[k + 1]
        risks.append(round(risk.risk_score(wind, rain, snow, load_lb) * RISK_SCALE))
        winds.append(round(wind))
        rains.append(round(rain * RAIN_SCALE))
        snows.append(round(snow * SNOW_SCALE))
    return risks, winds, rains, snows


def build_heatmap(req: HeatmapRequest) -> dict[str, Any]:
    """Build the full ``/api/heatmap`` response (SPEC §10)."""
    grid = heatmap_grid.build_grid(req.bounds, req.lines, settings.HEATMAP_MAX_CELLS)
    end = req.start_utc + timedelta(hours=FRAMES)  # last frame's precipitation stamp
    rounded = [open_meteo.round_coord(c) for c in grid.centers]
    forecasts = open_meteo.fetch_forecasts(rounded, req.start_utc, end)

    per_cell = [_cell_frames(forecasts[c], req.load_weight_lb) for c in rounded]
    layers = {
        "risk": ("score", RISK_SCALE, 0),
        "wind_mph": ("mph", 1, 1),
        "rain_in_hr": ("in/hr", RAIN_SCALE, 2),
        "snow_in_hr": ("in/hr", SNOW_SCALE, 3),
    }
    return {
        "start_utc": iso_z(req.start_utc),
        "times_utc": [iso_z(req.start_utc + timedelta(hours=k)) for k in range(FRAMES)],
        "grid": {
            "projection": "EPSG:3857",
            "bounds": {
                "west": round(grid.bounds.west, 5),
                "south": round(grid.bounds.south, 5),
                "east": round(grid.bounds.east, 5),
                "north": round(grid.bounds.north, 5),
            },
            "cols": grid.cols,
            "rows": grid.rows,
            "cell_size_m": round(grid.cell_size_m, 1),
            "lons": [round(v, 5) for v in grid.lons],
            "lats": [round(v, 5) for v in grid.lats],
            "cells": grid.cells,
        },
        "layers": {
            name: {
                "scale": scale,
                "unit": unit,
                "values": [[cell[slot][k] for cell in per_cell] for k in range(FRAMES)],
            }
            for name, (unit, scale, slot) in layers.items()
        },
        "meta": {
            "cells": len(grid.cells),
            "frames": FRAMES,
            "generated_at": iso_z(datetime.now(UTC)),
        },
    }

from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass
from itertools import pairwise

import numpy as np

from .geo import EARTH_RADIUS_MILES, haversine_miles, mercator_inverse, mercator_xy
from .models import LatLon

CORRIDOR_RADIUS_MILES = 50.0
PAD_DEGREES = 0.5
INITIAL_CELL_M = 20_000.0
CELL_GROWTH = 1.25
MAX_GRID_DIM = 120
DENSIFY_MILES = 5.0
MASK_CHUNK = 1024


@dataclass(frozen=True, slots=True)
class Bounds:
    west: float
    south: float
    east: float
    north: float


@dataclass(frozen=True, slots=True)
class Grid:
    bounds: Bounds
    cols: int
    rows: int
    cell_size_m: float
    lons: list[float]
    lats: list[float]
    cells: list[int]
    centers: list[LatLon]


def densify(line: Sequence[LatLon], step_miles: float = DENSIFY_MILES) -> list[LatLon]:
    out = [line[0]]
    for a, b in pairwise(line):
        steps = max(1, math.ceil(haversine_miles(a, b) / step_miles))
        out.extend(
            (a[0] + (b[0] - a[0]) * k / steps, a[1] + (b[1] - a[1]) * k / steps)
            for k in range(1, steps + 1)
        )
    return out


def _unit_vectors(points: np.ndarray) -> np.ndarray:
    lat, lon = np.radians(points[:, 0]), np.radians(points[:, 1])
    return np.column_stack([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)])


def corridor_mask(centers: np.ndarray, lines: Sequence[Sequence[LatLon]]) -> np.ndarray:
    """SPEC §10: cell centre within 50 miles (great circle) of any route."""
    route_vectors = _unit_vectors(np.array([p for line in lines for p in densify(line)]))
    cell_vectors = _unit_vectors(centers)
    min_cos = math.cos(CORRIDOR_RADIUS_MILES / EARTH_RADIUS_MILES)
    mask = np.zeros(len(centers), dtype=bool)
    for start in range(0, len(centers), MASK_CHUNK):
        chunk = cell_vectors[start : start + MASK_CHUNK]
        mask[start : start + MASK_CHUNK] = (chunk @ route_vectors.T).max(axis=1) >= min_cos
    return mask


def build_grid(bounds: Bounds, lines: Sequence[Sequence[LatLon]], max_cells: int) -> Grid:
    """SPEC §10: square Mercator cells, grown by 1.25 until the corridor fits the cell cap."""
    x0, y_bottom = mercator_xy(bounds.south - PAD_DEGREES, bounds.west - PAD_DEGREES)
    x1, y_top = mercator_xy(bounds.north + PAD_DEGREES, bounds.east + PAD_DEGREES)
    size = INITIAL_CELL_M
    while True:
        cols, rows = math.ceil((x1 - x0) / size), math.ceil((y_top - y_bottom) / size)
        if cols <= MAX_GRID_DIM and rows <= MAX_GRID_DIM:
            lons = [mercator_inverse(x0 + (c + 0.5) * size, 0.0)[1] for c in range(cols)]
            lats = [mercator_inverse(0.0, y_top - (r + 0.5) * size)[0] for r in range(rows)]
            centers = np.array([(lat, lon) for lat in lats for lon in lons])
            mask = corridor_mask(centers, lines)
            if int(mask.sum()) <= max_cells:
                break
        size *= CELL_GROWTH
    cells = np.flatnonzero(mask)
    north, west = mercator_inverse(x0, y_top)
    south, east = mercator_inverse(x0 + cols * size, y_top - rows * size)
    return Grid(
        bounds=Bounds(west, south, east, north),
        cols=cols,
        rows=rows,
        cell_size_m=size,
        lons=lons,
        lats=lats,
        cells=[int(i) for i in cells],
        centers=[(float(centers[i, 0]), float(centers[i, 1])) for i in cells],
    )

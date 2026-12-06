"""Adaptive Web Mercator grid with a corridor mask (SPEC §10)."""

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
_DENSIFY_MILES = 5.0


@dataclass(frozen=True, slots=True)
class Bounds:
    west: float
    south: float
    east: float
    north: float


@dataclass(frozen=True, slots=True)
class Grid:
    bounds: Bounds  # outer cell edges
    cols: int
    rows: int
    cell_size_m: float
    lons: list[float]  # cell-centre longitudes (len == cols)
    lats: list[float]  # cell-centre latitudes (len == rows), north → south
    cells: list[int]  # ascending row-major indices of corridor cells
    centers: list[LatLon]  # (lat, lon) for each entry of ``cells``


def _densify(line: Sequence[LatLon], step_miles: float = _DENSIFY_MILES) -> list[LatLon]:
    out: list[LatLon] = [line[0]]
    for a, b in pairwise(line):
        n = max(1, math.ceil(haversine_miles(a, b) / step_miles))
        for k in range(1, n + 1):
            f = k / n
            out.append((a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f))
    return out


def _unit_vectors(points: np.ndarray) -> np.ndarray:
    lat, lon = np.radians(points[:, 0]), np.radians(points[:, 1])
    return np.column_stack([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)])


def corridor_mask(centers: np.ndarray, lines: Sequence[Sequence[LatLon]]) -> np.ndarray:
    """Boolean mask: cell centre (lat, lon rows) within 50 mi (haversine) of any route (§10)."""
    route_pts = np.array([p for line in lines for p in _densify(line)])
    route_vec = _unit_vectors(route_pts)
    cell_vec = _unit_vectors(centers)
    # great-circle distance <= R  <=>  cos(angle) >= cos(R / earth_radius)
    threshold = math.cos(CORRIDOR_RADIUS_MILES / EARTH_RADIUS_MILES)
    mask = np.zeros(len(centers), dtype=bool)
    for start in range(0, len(centers), 1024):
        chunk = cell_vec[start : start + 1024]
        mask[start : start + 1024] = (chunk @ route_vec.T).max(axis=1) >= threshold
    return mask


def build_grid(
    bounds: Bounds,
    lines: Sequence[Sequence[LatLon]],
    max_cells: int,
    initial_cell_m: float = INITIAL_CELL_M,
) -> Grid:
    """Square Web-Mercator cells over the padded bbox, grown ×1.25 until the corridor holds
    ≤ ``max_cells`` cells and the grid is ≤ 120 × 120 (§10)."""
    x0, y_bottom = mercator_xy(bounds.south - PAD_DEGREES, bounds.west - PAD_DEGREES)
    x1, y_top = mercator_xy(bounds.north + PAD_DEGREES, bounds.east + PAD_DEGREES)
    width, height = x1 - x0, y_top - y_bottom
    size = initial_cell_m
    while True:
        cols, rows = math.ceil(width / size), math.ceil(height / size)
        if cols <= MAX_GRID_DIM and rows <= MAX_GRID_DIM:
            xs = x0 + (np.arange(cols) + 0.5) * size
            ys = y_top - (np.arange(rows) + 0.5) * size
            lons = [mercator_inverse(float(x), 0.0)[1] for x in xs]
            lats = [mercator_inverse(0.0, float(y))[0] for y in ys]
            centers = np.array([(lat, lon) for lat in lats for lon in lons])
            mask = corridor_mask(centers, lines)
            if int(mask.sum()) <= max_cells:
                break
        size *= CELL_GROWTH
    idx = np.flatnonzero(mask)
    north, west = mercator_inverse(x0, y_top)
    south, east = mercator_inverse(x0 + cols * size, y_top - rows * size)
    return Grid(
        bounds=Bounds(west=west, south=south, east=east, north=north),
        cols=cols,
        rows=rows,
        cell_size_m=size,
        lons=lons,
        lats=lats,
        cells=[int(i) for i in idx],
        centers=[(float(centers[i, 0]), float(centers[i, 1])) for i in idx],
    )

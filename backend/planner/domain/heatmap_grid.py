from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass

import numpy as np

from .geo import EARTH_RADIUS_MILES, mercator_inverse, mercator_xy
from .models import LatLon

CORRIDOR_RADIUS_MILES = 50.0
PAD_DEGREES = 0.5
INITIAL_CELL_M = 20_000.0
CELL_GROWTH = 1.25
MAX_GRID_DIM = 120
MIN_SEGMENT_NORM = 1e-12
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


def _unit_vectors(points: np.ndarray) -> np.ndarray:
    lat, lon = np.radians(points[:, 0]), np.radians(points[:, 1])
    return np.column_stack([np.cos(lat) * np.cos(lon), np.cos(lat) * np.sin(lon), np.sin(lat)])


def corridor_mask(centers: np.ndarray, lines: Sequence[Sequence[LatLon]]) -> np.ndarray:
    """SPEC §10: cell centre within 50 miles of any route, by exact great-circle distance to
    the line segments."""
    starts: list[LatLon] = []
    ends: list[LatLon] = []
    for line in lines:
        starts.extend(line[:-1])
        ends.extend(line[1:])
    a = _unit_vectors(np.array(starts))
    b = _unit_vectors(np.array(ends))
    normal = np.cross(a, b)
    length = np.linalg.norm(normal, axis=1)
    valid = length > MIN_SEGMENT_NORM
    normal = normal / np.where(valid, length, 1.0)[:, None]
    before_end = np.cross(b, normal)
    after_start = np.cross(normal, a)
    radius = CORRIDOR_RADIUS_MILES / EARTH_RADIUS_MILES
    max_cross, min_cos = math.sin(radius), math.cos(radius)
    cells = _unit_vectors(centers)
    mask = np.zeros(len(centers), dtype=bool)
    for start in range(0, len(centers), MASK_CHUNK):
        chunk = cells[start : start + MASK_CHUNK]
        within_arc = valid & (chunk @ after_start.T >= 0) & (chunk @ before_end.T >= 0)
        near_arc = within_arc & (np.abs(chunk @ normal.T) <= max_cross)
        near_end = np.maximum(chunk @ a.T, chunk @ b.T) >= min_cos
        mask[start : start + MASK_CHUNK] = (near_arc | near_end).any(axis=1)
    return mask


def lines_bounds(lines: Sequence[Sequence[LatLon]]) -> Bounds:
    lats = [lat for line in lines for lat, _ in line]
    lons = [lon for line in lines for _, lon in line]
    return Bounds(min(lons), min(lats), max(lons), max(lats))


def build_grid(lines: Sequence[Sequence[LatLon]], max_cells: int) -> Grid:
    """SPEC §10: square Mercator cells over the lines' padded bbox, grown by 1.25 to fit the cap."""
    bounds = lines_bounds(lines)
    x0, y_bottom = mercator_xy(bounds.south - PAD_DEGREES, bounds.west - PAD_DEGREES)
    x1, y_top = mercator_xy(bounds.north + PAD_DEGREES, bounds.east + PAD_DEGREES)
    size = INITIAL_CELL_M
    while True:
        cols = max(1, math.ceil((x1 - x0) / size))
        rows = max(1, math.ceil((y_top - y_bottom) / size))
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

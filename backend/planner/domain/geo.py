"""Geodesy helpers: haversine, polyline interpolation, Douglas–Peucker ranking, Web Mercator.

Implements the distance model of SPEC §3.1 and the Web Mercator grid maths of SPEC §10.
"""

from __future__ import annotations

import math
from bisect import bisect_right
from collections.abc import Sequence
from itertools import pairwise

import numpy as np

from .models import LatLon

EARTH_RADIUS_MILES = 3958.7613  # SPEC §3.1
_MERCATOR_RADIUS_M = 6378137.0
_MAX_MERCATOR_LAT = 85.05112878


def haversine_miles(a: LatLon, b: LatLon) -> float:
    """Great-circle distance in miles between two (lat, lon) points."""
    lat1, lon1 = math.radians(a[0]), math.radians(a[1])
    lat2, lon2 = math.radians(b[0]), math.radians(b[1])
    h = (
        math.sin((lat2 - lat1) / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    )
    return 2 * EARTH_RADIUS_MILES * math.asin(min(1.0, math.sqrt(h)))


def cumulative_miles(points: Sequence[LatLon], total_miles: float | None = None) -> list[float]:
    """Cumulative haversine distance per vertex, optionally scaled so the last equals ``total``.

    SPEC §3.1: keeps mile markers consistent with the provider's route total.
    """
    cum = [0.0]
    for prev, cur in pairwise(points):
        cum.append(cum[-1] + haversine_miles(prev, cur))
    if total_miles is not None and cum[-1] > 0:
        scale = total_miles / cum[-1]
        cum = [c * scale for c in cum]
    return cum


def interpolate_along(points: Sequence[LatLon], cum: Sequence[float], mile: float) -> LatLon:
    """Position at ``mile`` along the polyline by linear interpolation (SPEC §4)."""
    if mile <= cum[0]:
        return points[0]
    if mile >= cum[-1]:
        return points[-1]
    i = bisect_right(cum, mile) - 1
    seg = cum[i + 1] - cum[i]
    if seg <= 0:
        return points[i]
    f = (mile - cum[i]) / seg
    return (
        points[i][0] + (points[i + 1][0] - points[i][0]) * f,
        points[i][1] + (points[i + 1][1] - points[i][1]) * f,
    )


def mercator_xy(lat: float, lon: float) -> tuple[float, float]:
    """Project lat/lon (degrees) to Web Mercator metres (EPSG:3857)."""
    lat = max(-_MAX_MERCATOR_LAT, min(_MAX_MERCATOR_LAT, lat))
    x = _MERCATOR_RADIUS_M * math.radians(lon)
    y = _MERCATOR_RADIUS_M * math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))
    return x, y


def mercator_inverse(x: float, y: float) -> LatLon:
    """Inverse of :func:`mercator_xy`; returns (lat, lon) in degrees."""
    lon = math.degrees(x / _MERCATOR_RADIUS_M)
    lat = math.degrees(2 * math.atan(math.exp(y / _MERCATOR_RADIUS_M)) - math.pi / 2)
    return lat, lon


def rank_vertices(points: Sequence[LatLon], min_tolerance_m: float = 2.0) -> np.ndarray:
    """Douglas–Peucker importance per vertex (metres), computed once for any target size.

    Each vertex gets the perpendicular distance at which classic Douglas–Peucker would first
    keep it; endpoints get ``inf`` and vertices that never exceed ``min_tolerance_m`` get 0.
    Selecting the ``n`` most important vertices equals running Douglas–Peucker with the
    smallest tolerance that yields ≤ ``n`` vertices, so one ranking serves both the display
    geometry (~3000 vertices) and the corridor lines (≤ 200 vertices).
    """
    n = len(points)
    importance = np.zeros(n)
    if n == 0:
        return importance
    importance[0] = importance[-1] = np.inf
    if n <= 2:
        return importance
    xy = np.array([mercator_xy(lat, lon) for lat, lon in points])
    stack = [(0, n - 1)]
    while stack:
        lo, hi = stack.pop()
        if hi - lo < 2:
            continue
        seg = xy[lo + 1 : hi]
        a, b = xy[lo], xy[hi]
        d = b - a
        norm2 = float(d @ d)
        if norm2 == 0.0:
            dist = np.hypot(seg[:, 0] - a[0], seg[:, 1] - a[1])
        else:
            dist = np.abs(d[0] * (seg[:, 1] - a[1]) - d[1] * (seg[:, 0] - a[0])) / math.sqrt(norm2)
        k = int(np.argmax(dist))
        best = float(dist[k])
        if best < min_tolerance_m:
            continue
        mid = lo + 1 + k
        importance[mid] = best
        stack.append((lo, mid))
        stack.append((mid, hi))
    return importance


def select_vertices(
    points: Sequence[LatLon], importance: np.ndarray, max_vertices: int
) -> list[LatLon]:
    """Keep the ≤ ``max_vertices`` most important vertices, in original order."""
    n = len(points)
    if n <= max_vertices:
        return list(points)
    candidates = np.flatnonzero(importance > 0)
    if len(candidates) > max_vertices:
        order = np.argsort(-importance[candidates], kind="stable")[:max_vertices]
        candidates = np.sort(candidates[order])
    return [points[int(i)] for i in candidates]

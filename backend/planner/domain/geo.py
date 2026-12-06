from __future__ import annotations

import math
from bisect import bisect_right
from collections.abc import Sequence
from itertools import pairwise

import numpy as np

from .models import LatLon

EARTH_RADIUS_MILES = 3958.7613
KM_PER_MILE = 1.609344
MAX_TRIP_MILES = 1500 / KM_PER_MILE
MERCATOR_RADIUS_M = 6378137.0
MAX_MERCATOR_LAT = 85.05112878
MIN_SIMPLIFY_POINTS = 3
MIN_SPLIT_SPAN = 2
MIN_SIMPLIFY_TOLERANCE_M = 2.0


def haversine_miles(a: LatLon, b: LatLon) -> float:
    lat1, lon1 = math.radians(a[0]), math.radians(a[1])
    lat2, lon2 = math.radians(b[0]), math.radians(b[1])
    h = (
        math.sin((lat2 - lat1) / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    )
    return 2 * EARTH_RADIUS_MILES * math.asin(min(1.0, math.sqrt(h)))


def cumulative_miles(points: Sequence[LatLon], total_miles: float) -> list[float]:
    """SPEC §3.1: haversine per vertex, scaled so the last equals the provider total."""
    cum = [0.0]
    for prev, cur in pairwise(points):
        cum.append(cum[-1] + haversine_miles(prev, cur))
    scale = total_miles / cum[-1] if cum[-1] > 0 else 1.0
    return [c * scale for c in cum]


def interpolate_along(points: Sequence[LatLon], cum: Sequence[float], mile: float) -> LatLon:
    """SPEC §4: linear interpolation along the geometry."""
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
    lat = max(-MAX_MERCATOR_LAT, min(MAX_MERCATOR_LAT, lat))
    x = MERCATOR_RADIUS_M * math.radians(lon)
    y = MERCATOR_RADIUS_M * math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))
    return x, y


def mercator_inverse(x: float, y: float) -> LatLon:
    lon = math.degrees(x / MERCATOR_RADIUS_M)
    lat = math.degrees(2 * math.atan(math.exp(y / MERCATOR_RADIUS_M)) - math.pi / 2)
    return lat, lon


def rank_vertices(points: Sequence[LatLon]) -> np.ndarray:
    """Douglas-Peucker importance per vertex in metres (endpoints inf).

    Keeping the top-n by importance equals Douglas-Peucker at the smallest tolerance that
    leaves at most n vertices, so one pass serves both display and corridor simplification.
    """
    n = len(points)
    importance = np.zeros(n)
    if n:
        importance[0] = importance[-1] = np.inf
    if n < MIN_SIMPLIFY_POINTS:
        return importance
    xy = np.array([mercator_xy(lat, lon) for lat, lon in points])
    stack = [(0, n - 1)]
    while stack:
        lo, hi = stack.pop()
        if hi - lo < MIN_SPLIT_SPAN:
            continue
        seg = xy[lo + 1 : hi]
        a, b = xy[lo], xy[hi]
        d = b - a
        norm = math.hypot(d[0], d[1])
        if norm == 0.0:
            dist = np.hypot(seg[:, 0] - a[0], seg[:, 1] - a[1])
        else:
            dist = np.abs(d[0] * (seg[:, 1] - a[1]) - d[1] * (seg[:, 0] - a[0])) / norm
        k = int(np.argmax(dist))
        if dist[k] < MIN_SIMPLIFY_TOLERANCE_M:
            continue
        mid = lo + 1 + k
        importance[mid] = dist[k]
        stack.extend([(lo, mid), (mid, hi)])
    return importance


def select_vertices(
    points: Sequence[LatLon], importance: np.ndarray, max_vertices: int
) -> list[LatLon]:
    if len(points) <= max_vertices:
        return list(points)
    kept = np.flatnonzero(importance > 0)
    if len(kept) > max_vertices:
        top = np.argsort(-importance[kept], kind="stable")[:max_vertices]
        kept = np.sort(kept[top])
    return [points[int(i)] for i in kept]

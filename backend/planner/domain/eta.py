"""Drive-time profile, Hours-of-Service clock and truck position track (SPEC §3.1, §5)."""

from __future__ import annotations

from bisect import bisect_left, bisect_right
from collections.abc import Sequence
from dataclasses import dataclass

from .geo import interpolate_along
from .models import LatLon, Maneuver

BREAK_AFTER_DRIVE_S = 8 * 3600  # §5.1: 30-min break after 8 h driving
BREAK_DURATION_S = 30 * 60
REST_AFTER_DRIVE_S = 11 * 3600  # §5.1: 10-h rest after 11 h driving
REST_DURATION_S = 10 * 3600
TRACK_STEP_S = 600  # §5.2


def drive_time_profile(
    cum_miles: Sequence[float],
    maneuvers: Sequence[Maneuver],
    total_time_s: float,
) -> list[float]:
    """Cumulative drive seconds per shape vertex (§3.1).

    Each maneuver's time is spread over its vertices ``[begin, end]`` in proportion to
    distance; the result is non-decreasing and rescaled so the last vertex equals the
    provider's ``summary.time``.
    """
    n = len(cum_miles)
    drive = [0.0] * n
    covered_until = 0  # first vertex index not yet assigned
    clock = 0.0
    for m in maneuvers:
        b = min(max(m.begin_shape_index, 0), n - 1)
        e = min(max(m.end_shape_index, b), n - 1)
        if b > covered_until:  # gap between maneuvers: no time passes
            for k in range(covered_until, b):
                drive[k] = clock
        span = cum_miles[e] - cum_miles[b]
        for k in range(b, e + 1):
            frac = (cum_miles[k] - cum_miles[b]) / span if span > 0 else (1.0 if k == e else 0.0)
            drive[k] = clock + m.time_s * frac
        clock += m.time_s
        covered_until = max(covered_until, e + 1)
    for k in range(covered_until, n):
        drive[k] = clock
    # enforce monotonic and scale to summary time
    for k in range(1, n):
        if drive[k] < drive[k - 1]:
            drive[k] = drive[k - 1]
    if drive[-1] > 0:
        scale = total_time_s / drive[-1]
        drive = [d * scale for d in drive]
    return drive


def drive_s_at_mile(cum_miles: Sequence[float], drive_s: Sequence[float], mile: float) -> float:
    """``drive_s(mile)`` by linear interpolation along the profile (§3.1)."""
    if mile <= cum_miles[0]:
        return drive_s[0]
    if mile >= cum_miles[-1]:
        return drive_s[-1]
    i = bisect_right(cum_miles, mile) - 1
    seg = cum_miles[i + 1] - cum_miles[i]
    if seg <= 0:
        return drive_s[i + 1]
    return drive_s[i] + (drive_s[i + 1] - drive_s[i]) * (mile - cum_miles[i]) / seg


def mile_at_drive_s(cum_miles: Sequence[float], drive_s: Sequence[float], drive: float) -> float:
    """Inverse of :func:`drive_s_at_mile`: first mile where the drive clock reaches ``drive``."""
    if drive <= drive_s[0]:
        return cum_miles[0]
    if drive >= drive_s[-1]:
        return cum_miles[-1]
    i = bisect_left(drive_s, drive)  # drive_s[i-1] < drive <= drive_s[i]
    seg = drive_s[i] - drive_s[i - 1]
    if seg <= 0:
        return cum_miles[i]
    return cum_miles[i - 1] + (cum_miles[i] - cum_miles[i - 1]) * (drive - drive_s[i - 1]) / seg


@dataclass(frozen=True, slots=True)
class PlannedStop:
    """A mandatory stop; ``trigger_drive_s`` is the drive-clock reading where it happens."""

    kind: str  # "break" | "rest"
    trigger_drive_s: float
    duration_s: float


def plan_stops(total_drive_s: float, apply_hos: bool) -> list[PlannedStop]:
    """Breaks/rests for a driver starting fresh (§5.1).

    A stop is only inserted if driving remains after its threshold (strictly less than the
    total), so none occurs exactly at arrival.
    """
    if not apply_hos:
        return []
    stops: list[PlannedStop] = []
    drive_now = 0.0
    since_break = 0.0
    since_rest = 0.0
    while True:
        to_break = BREAK_AFTER_DRIVE_S - since_break
        to_rest = REST_AFTER_DRIVE_S - since_rest
        step = min(to_break, to_rest)
        trigger = drive_now + step
        if trigger >= total_drive_s:
            return stops
        drive_now = trigger
        since_break += step
        since_rest += step
        if to_rest <= to_break:  # rest wins ties and resets both counters
            stops.append(PlannedStop("rest", trigger, REST_DURATION_S))
            since_break = since_rest = 0.0
        else:
            stops.append(PlannedStop("break", trigger, BREAK_DURATION_S))
            since_break = 0.0


class Clock:
    """``clock(d) = d + Σ duration(b)`` for stops whose trigger is strictly before ``d`` (§5.1)."""

    def __init__(self, stops: Sequence[PlannedStop]):
        self.stops = list(stops)
        self._triggers = [s.trigger_drive_s for s in self.stops]
        self._offsets = [0.0]
        for s in self.stops:
            self._offsets.append(self._offsets[-1] + s.duration_s)

    def clock_s(self, drive_s: float) -> float:
        return drive_s + self._offsets[bisect_left(self._triggers, drive_s)]

    def stop_start_clock_s(self, index: int) -> float:
        """Clock reading at which stop ``index`` begins."""
        return self._triggers[index] + self._offsets[index]

    def drive_s_at_clock(self, clock_s: float) -> float:
        """Drive-clock reading at wall-clock offset ``clock_s`` (constant during stops)."""
        elapsed = 0.0
        for s in self.stops:
            start = s.trigger_drive_s + elapsed
            end = start + s.duration_s
            if clock_s < start:
                break
            if clock_s <= end:
                return s.trigger_drive_s
            elapsed += s.duration_s
        return clock_s - elapsed


def build_track(
    points: Sequence[LatLon],
    cum_miles: Sequence[float],
    drive_s: Sequence[float],
    clock: Clock,
    step_s: int = TRACK_STEP_S,
) -> list[LatLon]:
    """Truck positions every ``step_s`` of clock time; the last is the destination (§5.2)."""
    total_clock = clock.clock_s(drive_s[-1])
    times: list[float] = []
    t = 0.0
    while t < total_clock:
        times.append(t)
        t += step_s
    positions: list[LatLon] = []
    for t in times:
        mile = mile_at_drive_s(cum_miles, drive_s, clock.drive_s_at_clock(t))
        positions.append(interpolate_along(points, cum_miles, mile))
    positions.append(points[-1])
    return positions

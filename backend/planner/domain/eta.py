from __future__ import annotations

from bisect import bisect_left, bisect_right
from collections.abc import Sequence
from dataclasses import dataclass

from .geo import interpolate_along
from .models import LatLon, Maneuver

HOUR_S = 3600
BREAK_AFTER_DRIVE_S = 8 * HOUR_S
BREAK_DURATION_S = 30 * 60
REST_AFTER_DRIVE_S = 11 * HOUR_S
REST_DURATION_S = 10 * HOUR_S
TRACK_STEP_S = 600


def drive_time_profile(
    cum_miles: Sequence[float], maneuvers: Sequence[Maneuver], total_time_s: float
) -> list[float]:
    """SPEC §3.1: maneuver time spread over its vertices in proportion to distance."""
    n = len(cum_miles)
    drive = [0.0] * n
    covered_until = 0
    clock = 0.0
    for m in maneuvers:
        begin = min(max(m.begin_shape_index, 0), n - 1)
        end = min(max(m.end_shape_index, begin), n - 1)
        drive[covered_until:begin] = [clock] * max(0, begin - covered_until)
        span = cum_miles[end] - cum_miles[begin]
        for k in range(begin, end + 1):
            frac = (cum_miles[k] - cum_miles[begin]) / span if span > 0 else float(k == end)
            drive[k] = clock + m.time_s * frac
        clock += m.time_s
        covered_until = max(covered_until, end + 1)
    drive[covered_until:] = [clock] * (n - covered_until)
    for k in range(1, n):
        drive[k] = max(drive[k], drive[k - 1])
    scale = total_time_s / drive[-1] if drive[-1] > 0 else 1.0
    return [d * scale for d in drive]


def drive_s_at_mile(cum_miles: Sequence[float], drive_s: Sequence[float], mile: float) -> float:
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
    if drive <= drive_s[0]:
        return cum_miles[0]
    if drive >= drive_s[-1]:
        return cum_miles[-1]
    i = bisect_left(drive_s, drive)
    seg = drive_s[i] - drive_s[i - 1]
    if seg <= 0:
        return cum_miles[i]
    return cum_miles[i - 1] + (cum_miles[i] - cum_miles[i - 1]) * (drive - drive_s[i - 1]) / seg


@dataclass(frozen=True, slots=True)
class PlannedStop:
    kind: str
    trigger_drive_s: float
    duration_s: float


def plan_stops(total_drive_s: float, *, apply_hos: bool) -> list[PlannedStop]:
    """SPEC §5.1: 30 min after 8 h driving, 10 h after 11 h; none exactly at arrival."""
    stops: list[PlannedStop] = []
    if not apply_hos:
        return stops
    drive_now = since_break = since_rest = 0.0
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
        if to_rest <= to_break:
            stops.append(PlannedStop("rest", trigger, REST_DURATION_S))
            since_break = since_rest = 0.0
        else:
            stops.append(PlannedStop("break", trigger, BREAK_DURATION_S))
            since_break = 0.0


class Clock:
    """SPEC §5.1: clock(d) = d + sum of durations of stops triggered strictly before d."""

    def __init__(self, stops: Sequence[PlannedStop]) -> None:
        self.stops = list(stops)
        self._triggers = [s.trigger_drive_s for s in self.stops]
        self._offsets = [0.0]
        for s in self.stops:
            self._offsets.append(self._offsets[-1] + s.duration_s)

    def clock_s(self, drive_s: float) -> float:
        return drive_s + self._offsets[bisect_left(self._triggers, drive_s)]

    def stop_start_clock_s(self, index: int) -> float:
        return self._triggers[index] + self._offsets[index]

    def drive_s_at_clock(self, clock_s: float) -> float:
        elapsed = 0.0
        for stop in self.stops:
            start = stop.trigger_drive_s + elapsed
            if clock_s < start:
                break
            if clock_s <= start + stop.duration_s:
                return stop.trigger_drive_s
            elapsed += stop.duration_s
        return clock_s - elapsed


def build_track(
    points: Sequence[LatLon],
    cum_miles: Sequence[float],
    drive_s: Sequence[float],
    clock: Clock,
) -> list[LatLon]:
    """SPEC §5.2: a position every 600 s of clock time; the last is the destination."""
    total_clock = clock.clock_s(drive_s[-1])
    track: list[LatLon] = []
    t = 0.0
    while t < total_clock:
        mile = mile_at_drive_s(cum_miles, drive_s, clock.drive_s_at_clock(t))
        track.append(interpolate_along(points, cum_miles, mile))
        t += TRACK_STEP_S
    track.append(points[-1])
    return track

"""Checkpoint sampling and attribution windows (SPEC §4)."""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True, slots=True)
class Checkpoint:
    index: int
    mile: float
    window_start_mile: float
    window_end_mile: float
    is_destination: bool

    @property
    def window_miles(self) -> float:
        return self.window_end_mile - self.window_start_mile


def checkpoint_miles(total_miles: float, interval_miles: float) -> list[float]:
    """Miles ``0, N, 2N, … kN`` (all < total) followed by the destination at ``total`` (§4)."""
    miles: list[float] = []
    k = 0
    while k * interval_miles < total_miles:
        miles.append(k * interval_miles)
        k += 1
    miles.append(total_miles)
    return miles


def build_checkpoints(total_miles: float, interval_miles: float) -> list[Checkpoint]:
    """Checkpoints with attribution windows: each owns the span between midpoints with its
    neighbours; the first owns ``[0, mid]`` and the last ``[mid, total]`` (§4). Window lengths
    sum exactly to ``total_miles``."""
    miles = checkpoint_miles(total_miles, interval_miles)
    n = len(miles)
    result: list[Checkpoint] = []
    for i, mile in enumerate(miles):
        start = 0.0 if i == 0 else (miles[i - 1] + mile) / 2
        end = total_miles if i == n - 1 else (mile + miles[i + 1]) / 2
        result.append(Checkpoint(i, mile, start, end, is_destination=i == n - 1))
    return result

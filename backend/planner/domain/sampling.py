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
    """SPEC §4: 0, N, 2N, ... below total, then the destination."""
    miles: list[float] = []
    k = 0
    while k * interval_miles < total_miles:
        miles.append(k * interval_miles)
        k += 1
    miles.append(total_miles)
    return miles


def build_checkpoints(total_miles: float, interval_miles: float) -> list[Checkpoint]:
    """SPEC §4: each checkpoint owns the span between midpoints with its neighbours."""
    miles = checkpoint_miles(total_miles, interval_miles)
    last = len(miles) - 1
    return [
        Checkpoint(
            index=i,
            mile=mile,
            window_start_mile=0.0 if i == 0 else (miles[i - 1] + mile) / 2,
            window_end_mile=total_miles if i == last else (mile + miles[i + 1]) / 2,
            is_destination=i == last,
        )
        for i, mile in enumerate(miles)
    ]

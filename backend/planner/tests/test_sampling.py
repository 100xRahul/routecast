import itertools
import math

import pytest

from planner.domain.sampling import build_checkpoints, checkpoint_miles


@pytest.mark.parametrize("interval", [10, 25, 50])
def test_checkpoint_positions_and_destination(interval):
    miles = checkpoint_miles(137.0, interval)
    assert miles[0] == 0
    assert miles[-1] == 137.0
    assert miles[:-1] == [k * interval for k in range(len(miles) - 1)]
    assert all(m < 137.0 for m in miles[:-1])


def test_exact_multiple_does_not_duplicate_destination():
    assert checkpoint_miles(50.0, 25) == [0, 25, 50.0]
    assert checkpoint_miles(25.0, 10) == [0, 10, 20, 25.0]


@pytest.mark.parametrize("interval", [10, 25, 50])
@pytest.mark.parametrize("total", [3.2, 49.9, 50.0, 888.5])
def test_windows_tile_the_route(interval, total):
    cps = build_checkpoints(total, interval)
    assert cps[0].window_start_mile == 0.0
    assert cps[-1].window_end_mile == total
    assert cps[-1].is_destination and not any(c.is_destination for c in cps[:-1])
    for a, b in itertools.pairwise(cps):
        assert a.window_end_mile == b.window_start_mile
    assert math.isclose(sum(c.window_miles for c in cps), total)


def test_window_midpoints():
    cps = build_checkpoints(60.0, 25)  # miles 0, 25, 50, 60
    assert [(c.window_start_mile, c.window_end_mile) for c in cps] == [
        (0.0, 12.5),
        (12.5, 37.5),
        (37.5, 55.0),
        (55.0, 60.0),
    ]

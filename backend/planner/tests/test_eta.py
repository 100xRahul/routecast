import itertools
import math

import pytest

from planner.domain import eta
from planner.domain.models import Maneuver

H = 3600


def man(b, e, t, length=0.0):
    return Maneuver(b, e, t, length, None)


class TestDriveProfile:
    def test_time_distributed_proportionally_to_distance(self):
        cum = [0.0, 1.0, 4.0, 5.0, 10.0]
        profile = eta.drive_time_profile(cum, [man(0, 2, 400), man(2, 4, 600)], 1000)
        assert profile == pytest.approx([0, 100, 400, 400 + 600 / 6, 1000])

    def test_monotonic_and_scaled_to_summary_time(self):
        cum = [0.0, 2.0, 2.0, 6.0]
        profile = eta.drive_time_profile(cum, [man(0, 1, 50), man(1, 3, 50)], 200)
        assert profile[-1] == pytest.approx(200)
        assert all(a <= b for a, b in itertools.pairwise(profile))

    def test_interpolation_both_ways(self):
        cum = [0.0, 10.0, 20.0]
        drive = [0.0, 600.0, 1800.0]
        assert eta.drive_s_at_mile(cum, drive, 15.0) == pytest.approx(1200)
        assert eta.mile_at_drive_s(cum, drive, 1200) == pytest.approx(15.0)
        assert eta.drive_s_at_mile(cum, drive, 99) == 1800
        assert eta.mile_at_drive_s(cum, drive, 0) == 0.0


class TestHoursOfService:
    def test_twenty_hour_drive(self):
        stops = eta.plan_stops(20 * H, apply_hos=True)
        assert [(s.kind, s.trigger_drive_s, s.duration_s) for s in stops] == [
            ("break", 8 * H, 30 * 60),
            ("rest", 11 * H, 10 * H),
            ("break", 19 * H, 30 * 60),
        ]
        assert eta.Clock(stops).clock_s(20 * H) == 31 * H

    def test_clock_counts_only_strictly_earlier_stops(self):
        clock = eta.Clock(eta.plan_stops(20 * H, True))
        assert clock.clock_s(8 * H) == 8 * H  # arriving at the break location: not yet taken
        assert clock.clock_s(8 * H + 1) == 8 * H + 1 + 1800
        assert clock.clock_s(11 * H + 1) == 11 * H + 1 + 1800 + 10 * H

    def test_no_stop_exactly_at_arrival(self):
        assert eta.plan_stops(8 * H, True) == []
        assert [s.kind for s in eta.plan_stops(8 * H + 1, True)] == ["break"]
        assert [s.kind for s in eta.plan_stops(11 * H, True)] == ["break"]  # rest at arrival: none
        assert [s.kind for s in eta.plan_stops(11 * H + 1, True)] == ["break", "rest"]

    def test_hos_off_is_identity(self):
        assert eta.plan_stops(50 * H, apply_hos=False) == []
        clock = eta.Clock([])
        assert clock.clock_s(12345.0) == 12345.0
        assert clock.drive_s_at_clock(12345.0) == 12345.0

    def test_stop_start_clock_and_inverse(self):
        clock = eta.Clock(eta.plan_stops(20 * H, True))
        assert clock.stop_start_clock_s(0) == 8 * H
        assert clock.stop_start_clock_s(1) == 11 * H + 1800
        assert clock.stop_start_clock_s(2) == 19 * H + 1800 + 10 * H
        # position frozen while resting
        assert clock.drive_s_at_clock(8 * H + 900) == 8 * H
        assert clock.drive_s_at_clock(12 * H) == 11 * H
        assert clock.drive_s_at_clock(31 * H) == 20 * H


class TestTrack:
    def points(self):
        return [(0.0, 0.0), (0.0, 1.0)], [0.0, 100.0]

    def test_last_point_is_destination_and_step_is_600(self):
        pts, cum = self.points()
        track = eta.build_track(pts, cum, [0.0, 3600.0], eta.Clock([]))
        assert len(track) == 7  # 0, 600, …, 3000, then destination at 3600
        assert track[0] == (0.0, 0.0)
        assert track[1][1] == pytest.approx(1 / 6)
        assert track[-1] == (0.0, 1.0)

    def test_no_duplicate_when_total_is_multiple_of_step_and_constant_during_break(self):
        pts, cum = self.points()
        stops = [eta.PlannedStop("break", 1800.0, 1800.0)]
        clock = eta.Clock(stops)
        track = eta.build_track(pts, cum, [0.0, 3600.0], clock)
        assert len(track) == 1 + math.ceil(5400 / 600)  # clock total 5400 s
        at_break = [p for i, p in enumerate(track[:-1]) if 1800 <= i * 600 <= 3600]
        assert len(set(at_break)) == 1
        assert at_break[0][1] == pytest.approx(0.5)
        assert track[-1] == (0.0, 1.0)

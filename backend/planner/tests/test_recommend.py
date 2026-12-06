import pytest

from planner.domain.recommend import RouteMetrics, recommend


def route(rid, rank, nt=0.0, sev=0.0, high=0.0, avg=0.1, t=36000, name=None):
    return RouteMetrics(rid, name or f"via R{rid}", rank, nt, sev, high, avg, t)


def decided(rec, rid):
    return next(c for c in rec.comparisons if c.route_id == rid)


def test_no_travel_miles_decide_first():
    rec = recommend([route("A", 0, nt=5, sev=0), route("B", 1, nt=0, sev=90)])
    assert rec.route_id == "B"
    c = decided(rec, "A")
    assert c.decided_by == "no_travel_miles"
    assert c.detail == "Route A: 5.0 No-Travel miles vs 0.0 on Route B"
    assert rec.ranks == {"B": 1, "A": 2}


def test_severe_miles_decide_second():
    rec = recommend([route("A", 0, sev=25), route("B", 1, sev=0, high=80)])
    assert rec.route_id == "B"
    assert decided(rec, "A").decided_by == "severe_miles"
    assert decided(rec, "A").detail == "Route A: 25.0 Severe miles vs 0.0 on Route B"
    assert "avoids all Severe weather" in rec.headline


def test_high_miles_then_average_risk_then_time():
    rec = recommend([route("A", 0, high=10), route("B", 1, high=2)])
    assert (rec.route_id, decided(rec, "A").decided_by) == ("B", "high_miles")
    assert decided(rec, "A").detail == "Route A: 10.0 High miles vs 2.0 on Route B"

    rec = recommend([route("A", 0, avg=0.5), route("B", 1, avg=0.25)])
    assert (rec.route_id, decided(rec, "A").decided_by) == ("B", "average_risk")
    assert decided(rec, "A").detail == "Route A: average risk 0.500 vs 0.250 on Route B"

    rec = recommend([route("A", 0, t=40000), route("B", 1, t=40000 - 42 * 60)])
    assert (rec.route_id, decided(rec, "A").decided_by) == ("B", "trip_time_s")
    assert decided(rec, "A").detail == "Same weather exposure; Route B is 42 min faster"
    assert rec.headline.endswith(
        "is the fastest option; weather exposure is the same on all routes."
    )


def test_long_time_gap_uses_hours():
    rec = recommend([route("A", 0, t=40000 + 3600 + 5 * 60), route("B", 1, t=40000)])
    assert decided(rec, "A").detail == "Same weather exposure; Route B is 1 h 5 min faster"


def test_provider_rank_is_final_tiebreak():
    rec = recommend([route("A", 0), route("B", 1)])
    assert rec.route_id == "A"
    assert decided(rec, "B").decided_by == "provider_rank"


def test_rounding_tolerance_prevents_float_noise_from_deciding():
    # 25.04 vs 25.00 severe miles are equal at 0.1 precision → falls through to high miles.
    rec = recommend([route("A", 0, sev=25.04, high=1.0), route("B", 1, sev=25.0, high=0.5)])
    assert rec.route_id == "B"
    assert decided(rec, "A").decided_by == "high_miles"
    # average risk within 0.0005 is a tie → trip time decides.
    rec = recommend([route("A", 0, avg=0.1004, t=100), route("B", 1, avg=0.1, t=50)])
    assert (rec.route_id, decided(rec, "A").decided_by) == ("B", "trip_time_s")
    # trip time compared on whole seconds
    rec = recommend([route("A", 0, t=100.4), route("B", 1, t=100.2)])
    assert decided(rec, "B").decided_by == "provider_rank"


def test_advisories():
    clear = recommend([route("A", 0), route("B", 1, sev=3)])
    assert clear.advisory is None and clear.advisory_message is None

    severe = recommend([route("A", 0, sev=10), route("B", 1, sev=20)])
    assert severe.advisory == "severe"
    assert severe.advisory_message
    assert "Severe" in severe.headline and "still crosses" in severe.headline

    blocked = recommend([route("A", 0, nt=4, sev=10), route("B", 1, nt=6)])
    assert blocked.advisory == "no_travel"
    assert blocked.advisory_message == (
        "Every route crosses No-Travel conditions. Delay departure — use the forecast slider "
        "to find a safer window."
    )


def test_headline_variants():
    assert "only truck route" in recommend([route("A", 0, name="via I-35")]).headline
    assert (
        recommend([route("A", 0, nt=2), route("B", 1)]).headline
        == "Route B (via RB) avoids all No-Travel and Severe weather and is the safest option."
    )
    assert (
        recommend([route("A", 0, high=9), route("B", 1, high=1)]).headline
        == "Route B (via RB) has the lowest weather risk and is the safest option."
    )


def test_ranks_are_dense_and_ordered():
    rec = recommend([route("A", 0, sev=9), route("B", 1, sev=0), route("C", 2, sev=3)])
    assert rec.ranks == {"B": 1, "C": 2, "A": 3}
    assert [c.route_id for c in rec.comparisons] == ["A", "C"]


@pytest.mark.parametrize("n", [1, 2, 3])
def test_winner_has_rank_one(n):
    rec = recommend([route("ABC"[i], i, sev=i) for i in range(n)])
    assert rec.ranks[rec.route_id] == 1

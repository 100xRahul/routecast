from __future__ import annotations

import math
from collections.abc import Iterator
from datetime import UTC, datetime
from typing import Any

import httpx
import pytest
import respx
import time_machine
from django.core.cache import cache
from django.core.management import call_command
from rest_framework.test import APIClient
from rest_framework.throttling import ScopedRateThrottle

from planner.api.serializers import PlanRequestSerializer
from planner.domain.geo import EARTH_RADIUS_MILES
from planner.providers import open_meteo

from .fake_upstream import (
    OPEN_METEO_URL,
    PHOTON_URL,
    VALHALLA_URL,
    fake_open_meteo,
    load_fixture,
)

NOW = datetime(2026, 12, 6, 18, 0, tzinfo=UTC)
PLAN_BODY: dict[str, Any] = {
    "origin": {"lat": 32.7767, "lon": -96.797, "label": "Dallas, Texas, United States"},
    "destination": {"lat": 32.0954, "lon": -96.4689, "label": "Corsicana, Texas, United States"},
    "departure_local": "2026-12-07T06:00",
    "load_weight_lb": 42000,
    "interval_miles": 25,
    "apply_hos": True,
}
CORRIDOR = {
    "lines": [[[-96.797, 32.7767], [-96.4689, 32.0954]]],
}
HEATMAP_BODY = {"corridor": CORRIDOR, "start_utc": "2026-12-07T12:00:00Z", "load_weight_lb": 42000}
ROUTE_KEYS = {
    "id", "name", "provider_rank", "rank", "is_recommended", "distance_miles", "drive_time_s",
    "trip_time_s", "departure_utc", "arrival_utc", "arrival_timezone", "flags", "geometry",
    "checkpoints", "rest_stops", "track", "risk_summary",
}  # fmt: skip
CHECKPOINT_KEYS = {
    "index", "mile", "window_start_mile", "window_end_mile", "lat", "lon", "eta_utc", "timezone",
    "is_destination", "weather", "risk",
}  # fmt: skip


@pytest.fixture
def client() -> Iterator[APIClient]:
    with time_machine.travel(NOW, tick=False):
        yield APIClient()


def error_code(response: Any, status: int) -> str:
    assert response.status_code == status
    error = response.json()["error"]
    assert error["message"]
    return str(error["code"])


@respx.mock
def test_plan_happy_path_matches_contract(client: APIClient) -> None:
    respx.post(VALHALLA_URL).mock(
        return_value=httpx.Response(200, json=load_fixture("valhalla_route.json"))
    )
    respx.get(OPEN_METEO_URL).mock(side_effect=fake_open_meteo)
    response = client.post("/api/plan", PLAN_BODY)
    assert response.status_code == 200
    plan = response.json()
    assert set(plan) == {
        "inputs",
        "routes",
        "recommendation",
        "corridor",
        "heatmap_start_utc",
        "meta",
    }
    assert plan["inputs"]["departure_utc"] == "2026-12-07T12:00:00Z"
    assert plan["inputs"]["gross_weight_lb"] == 77000
    assert plan["meta"]["routes_returned"] == 3
    winner = next(r for r in plan["routes"] if r["is_recommended"])
    assert plan["recommendation"]["route_id"] == winner["id"]
    for route in plan["routes"]:
        assert set(route) == ROUTE_KEYS
        etas = [c["eta_utc"] for c in route["checkpoints"]]
        elapsed = datetime.fromisoformat(route["arrival_utc"]) - datetime.fromisoformat(
            route["departure_utc"]
        )
        assert elapsed.total_seconds() == route["trip_time_s"]
        assert etas == sorted(etas)
        assert etas[-1] == route["arrival_utc"]
        assert sum(route["risk_summary"]["miles_by_level"].values()) == pytest.approx(
            route["distance_miles"], abs=0.3
        )
        assert route["track"]["points"][-1] == route["geometry"]["coordinates"][-1]
        for checkpoint in route["checkpoints"]:
            assert set(checkpoint) == CHECKPOINT_KEYS
            assert checkpoint["timezone"] == "America/Chicago"
            assert checkpoint["weather"]["wind_mph"] == 30.0
            expected = "high" if checkpoint["weather"]["rain_in_hr"] else "moderate"
            assert checkpoint["risk"]["level"] == expected


@respx.mock
def test_long_trip_inserts_hos_rest_stops(client: APIClient) -> None:
    payload = load_fixture("valhalla_route.json")
    for trip in [payload["trip"], *(a["trip"] for a in payload["alternates"])]:
        trip["summary"]["time"] *= 20
        trip["summary"]["length"] *= 20
        for maneuver in trip["legs"][0]["maneuvers"]:
            maneuver["time"] *= 20
            maneuver["length"] *= 20
    respx.post(VALHALLA_URL).mock(return_value=httpx.Response(200, json=payload))
    respx.get(OPEN_METEO_URL).mock(side_effect=fake_open_meteo)
    route = client.post("/api/plan", PLAN_BODY).json()["routes"][0]
    assert [s["type"] for s in route["rest_stops"]] == ["break", "rest"]
    assert route["rest_stops"][0]["start_utc"] == "2026-12-07T20:00:00Z"
    assert route["trip_time_s"] == route["drive_time_s"] + 1800 + 36000
    off = client.post("/api/plan", {**PLAN_BODY, "apply_hos": False}).json()["routes"][0]
    assert off["rest_stops"] == []
    assert off["trip_time_s"] == off["drive_time_s"]


@respx.mock
def test_heatmap_happy_path_and_corridor_round_trip(client: APIClient) -> None:
    respx.get(OPEN_METEO_URL).mock(side_effect=fake_open_meteo)
    response = client.post("/api/heatmap", HEATMAP_BODY)
    assert response.status_code == 200
    heatmap = response.json()
    cells = heatmap["grid"]["cells"]
    assert len(heatmap["times_utc"]) == 49
    assert 0 < len(cells) <= 280
    assert heatmap["meta"] == {
        "cells": len(cells),
        "frames": 49,
        "generated_at": "2026-12-06T18:00:00Z",
    }
    for name, scale in {"risk": 10, "wind_mph": 1, "rain_in_hr": 100, "snow_in_hr": 100}.items():
        layer = heatmap["layers"][name]
        assert layer["scale"] == scale
        assert len(layer["values"]) == 49
        assert all(len(frame) == len(cells) for frame in layer["values"])
    rain = heatmap["layers"]["rain_in_hr"]["values"]
    for frame, stamp in enumerate(heatmap["times_utc"]):
        stamped_hour = (int(stamp[11:13]) + 1) % 24
        assert set(rain[frame]) == {30 if stamped_hour % 6 == 0 else 0}


@pytest.mark.parametrize(
    ("patch", "field"),
    [
        ({"load_weight_lb": 80001}, "load_weight_lb"),
        ({"interval_miles": 30}, "interval_miles"),
        ({"departure_local": "2026-12-07 06:00"}, "departure_local"),
        ({"departure_local": "2026-12-06T10:30"}, "departure_local"),
        ({"departure_local": "2026-12-14T00:00"}, "departure_local"),
        ({"origin": {"lat": 91, "lon": 0, "label": "x"}}, "origin.lat"),
        ({"destination": {"lat": 32.7767, "lon": -96.796, "label": "Next door"}}, "destination"),
    ],
)
def test_plan_validation_envelope(client: APIClient, patch: dict[str, Any], field: str) -> None:
    response = client.post("/api/plan", {**PLAN_BODY, **patch})
    assert error_code(response, 400) == "validation_error"
    assert field in response.json()["error"]["details"]


@pytest.mark.parametrize(
    ("miles_apart", "accepted"),
    [(931, True), (933, False)],
)
@pytest.mark.usefixtures("client")
def test_trip_distance_cap_boundary(miles_apart: int, *, accepted: bool) -> None:
    miles_per_degree = EARTH_RADIUS_MILES * math.pi / 180
    destination = {**PLAN_BODY["origin"], "lat": 32.7767 + miles_apart / miles_per_degree}
    serializer = PlanRequestSerializer(data={**PLAN_BODY, "destination": destination})
    assert serializer.is_valid() is accepted
    if not accepted:
        assert f"{miles_apart} mi apart" in serializer.errors["destination"][0]
        assert "at most 932 mi" in serializer.errors["destination"][0]


def test_health_reports_the_trip_limit(client: APIClient) -> None:
    body = client.get("/api/health").json()
    assert body == {"status": "ok", "limits": {"max_trip_miles": 932}}


def test_dst_gap_departure_is_rejected() -> None:
    with time_machine.travel(datetime(2027, 3, 13, 12, 0, tzinfo=UTC), tick=False):
        response = APIClient().post(
            "/api/plan", {**PLAN_BODY, "departure_local": "2027-03-14T02:30"}
        )
    assert error_code(response, 400) == "validation_error"
    assert "departure_local" in response.json()["error"]["details"]


ZIG_ZAG = [[[-180.0, 0.0] if i % 2 == 0 else [-120.0, 40.0] for i in range(300)]] * 3


@pytest.mark.parametrize(
    ("patch", "field"),
    [
        ({"start_utc": "2026-12-07T12:30:00Z"}, "start_utc"),
        ({"corridor": {"lines": ZIG_ZAG}}, "corridor"),
        ({"corridor": {"lines": [[[-1, 89.2], [1, 89.2]]]}}, "corridor.lines"),
        ({"corridor": {"lines": [[[-130, 30], [-60, 40]]]}}, "corridor"),
        ({"corridor": {"lines": [CORRIDOR["lines"][0]] * 4}}, "corridor.lines"),
    ],
)
def test_heatmap_validation_envelope(client: APIClient, patch: dict[str, Any], field: str) -> None:
    response = client.post("/api/heatmap", {**HEATMAP_BODY, **patch})
    assert error_code(response, 400) == "validation_error"
    assert any(key.startswith(field) for key in response.json()["error"]["details"])


@pytest.mark.parametrize(
    ("reply", "status", "code"),
    [
        (httpx.Response(400, json={"error_code": 442, "error": "No path"}), 404, "no_route"),
        (
            httpx.Response(400, json={"error_code": 154, "error": "Path distance"}),
            400,
            "validation_error",
        ),
        (httpx.Response(500), 502, "routing_unavailable"),
        (httpx.ReadTimeout("slow"), 504, "upstream_timeout"),
    ],
)
def test_routing_failures_use_the_error_envelope(
    client: APIClient, reply: httpx.Response | Exception, status: int, code: str
) -> None:
    with respx.mock:
        route = respx.post(VALHALLA_URL)
        if isinstance(reply, Exception):
            route.mock(side_effect=reply)
        else:
            route.mock(return_value=reply)
        assert error_code(client.post("/api/plan", PLAN_BODY), status) == code


@respx.mock
def test_weather_failure_is_an_error_not_a_fallback(client: APIClient) -> None:
    respx.post(VALHALLA_URL).mock(
        return_value=httpx.Response(200, json=load_fixture("valhalla_route.json"))
    )
    respx.get(OPEN_METEO_URL).mock(return_value=httpx.Response(500, json={"reason": "down"}))
    assert error_code(client.post("/api/plan", PLAN_BODY), 502) == "weather_unavailable"


@pytest.mark.parametrize(("headers", "retry_after_s"), [({"Retry-After": "42"}, 42), ({}, 60)])
@respx.mock
def test_upstream_429_becomes_rate_limited(
    client: APIClient, headers: dict[str, str], retry_after_s: int
) -> None:
    respx.post(VALHALLA_URL).mock(
        return_value=httpx.Response(200, json=load_fixture("valhalla_route.json"))
    )
    respx.get(OPEN_METEO_URL).mock(return_value=httpx.Response(429, headers=headers))
    response = client.post("/api/plan", PLAN_BODY)
    assert error_code(response, 429) == "rate_limited"
    error = response.json()["error"]
    assert error["message"].startswith("The free weather service's request limit was reached")
    assert error["details"] == {"retry_after_s": retry_after_s}


@pytest.mark.parametrize(("limit_offset", "accepted"), [(0, True), (-1, False)])
@respx.mock
def test_weather_location_budget_boundary(
    client: APIClient, settings: Any, limit_offset: int, *, accepted: bool
) -> None:
    respx.post(VALHALLA_URL).mock(
        return_value=httpx.Response(200, json=load_fixture("valhalla_route.json"))
    )
    meteo = respx.get(OPEN_METEO_URL).mock(side_effect=fake_open_meteo)
    routes = client.post("/api/plan", PLAN_BODY).json()["routes"]
    needed = len(
        {
            open_meteo.round_coord((c["lat"], c["lon"]))
            for route in routes
            for c in route["checkpoints"]
        }
    )
    cache.clear()
    meteo.reset()
    settings.PLAN_MAX_WEATHER_LOCATIONS = needed + limit_offset
    response = client.post("/api/plan", PLAN_BODY)
    if accepted:
        assert response.status_code == 200
        return
    assert error_code(response, 400) == "validation_error"
    message = response.json()["error"]["details"]["interval_miles"][0]
    assert message.startswith(f"This trip needs {needed} weather points at 25-mile")
    assert meteo.call_count == 0


@respx.mock
def test_geocode_results_and_rate_limit(client: APIClient, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setitem(ScopedRateThrottle.THROTTLE_RATES, "geocode", "1/hour")
    respx.get(PHOTON_URL).mock(
        return_value=httpx.Response(200, json=load_fixture("photon_dallas.json"))
    )
    first = client.get("/api/geocode", {"q": "Dallas"})
    assert first.json()["results"][0] == {
        "label": "Dallas, Texas, United States",
        "name": "Dallas",
        "lat": pytest.approx(32.78, abs=0.1),
        "lon": pytest.approx(-96.8, abs=0.1),
        "timezone": "America/Chicago",
    }
    limited = client.get("/api/geocode", {"q": "Dallas"})
    assert error_code(limited, 429) == "rate_limited"
    assert int(limited["Retry-After"]) > 0


def test_system_checks_pass() -> None:
    call_command("check", fail_level="WARNING")

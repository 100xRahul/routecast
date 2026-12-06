"""API tests with mocked providers; the happy-path response is checked key-for-key vs API.md."""

from __future__ import annotations

from datetime import UTC, datetime

import httpx
import pytest
import respx
import time_machine
from rest_framework.test import APIClient
from rest_framework.throttling import ScopedRateThrottle

from .helpers import fake_open_meteo, load_fixture

VALHALLA = "https://valhalla1.openstreetmap.de/route"
OPEN_METEO = "https://api.open-meteo.com/v1/forecast"
PHOTON = "https://photon.komoot.io/api/"
NOW = datetime(2026, 12, 6, 18, 0, tzinfo=UTC)

PLAN_BODY = {
    "origin": {"lat": 32.7767, "lon": -96.797, "label": "Dallas, Texas, United States"},
    "destination": {"lat": 32.0954, "lon": -96.4689, "label": "Corsicana, Texas, United States"},
    "departure_local": "2026-12-07T06:00",
    "load_weight_lb": 42000,
    "interval_miles": 25,
    "apply_hos": True,
}

ROUTE_KEYS = {
    "id", "name", "provider_rank", "rank", "is_recommended", "distance_miles", "drive_time_s",
    "trip_time_s", "departure_utc", "arrival_utc", "arrival_timezone", "flags", "geometry",
    "checkpoints", "rest_stops", "track", "risk_summary",
}  # fmt: skip
CHECKPOINT_KEYS = {
    "index", "mile", "window_start_mile", "window_end_mile", "lat", "lon", "eta_utc", "timezone",
    "is_destination", "weather", "risk",
}  # fmt: skip
WEATHER_KEYS = {
    "wind_mph", "gust_mph", "rain_in_hr", "snow_in_hr", "temperature_f", "weather_code", "description",
}  # fmt: skip
RISK_KEYS = {"level", "level_index", "score", "factors", "drivers", "summary"}
LEVELS = {"low", "moderate", "high", "severe", "no_travel"}


@pytest.fixture
def client():
    return APIClient()


@pytest.fixture
def frozen():
    with time_machine.travel(NOW, tick=False):
        yield


def mock_providers(mock: respx.MockRouter) -> None:
    mock.post(VALHALLA).mock(
        return_value=httpx.Response(200, json=load_fixture("valhalla_route.json"))
    )
    mock.get(OPEN_METEO).mock(side_effect=fake_open_meteo)


def error_of(response, status, code):
    assert response.status_code == status, response.content
    body = response.json()
    assert set(body) == {"error"} and body["error"]["code"] == code
    assert isinstance(body["error"]["message"], str) and body["error"]["message"]
    return body["error"]


class TestHealth:
    def test_health(self, client):
        response = client.get("/api/health")
        assert response.status_code == 200 and response.json() == {"status": "ok"}

    def test_unknown_path_is_json_envelope(self, client):
        error_of(client.get("/api/nope"), 404, "not_found")

    def test_method_not_allowed_envelope(self, client):
        error_of(client.get("/api/plan"), 405, "method_not_allowed")


class TestGeocode:
    @respx.mock
    def test_results_shape(self, client):
        respx.get(PHOTON).mock(
            return_value=httpx.Response(200, json=load_fixture("photon_dallas.json"))
        )
        response = client.get("/api/geocode", {"q": "Dallas", "limit": 3})
        assert response.status_code == 200
        results = response.json()["results"]
        assert results and set(results[0]) == {"label", "name", "lat", "lon", "timezone"}
        assert results[0]["label"] == "Dallas, Texas, United States"
        assert results[0]["timezone"] == "America/Chicago"

    @pytest.mark.parametrize("params", [{}, {"q": "ab"}, {"q": "   a "}, {"q": "Dallas", "limit": 0},
                                        {"q": "Dallas", "limit": 11}, {"q": "Dallas", "limit": "x"}])  # fmt: skip
    def test_validation(self, client, params):
        error = error_of(client.get("/api/geocode", params), 400, "validation_error")
        assert error["details"]

    @respx.mock
    def test_upstream_failure_is_502_envelope(self, client):
        respx.get(PHOTON).mock(return_value=httpx.Response(500))
        error_of(client.get("/api/geocode", {"q": "Dallas"}), 502, "geocoding_unavailable")

    def test_rate_limit_envelope_with_retry_after(self, client, monkeypatch):
        monkeypatch.setitem(ScopedRateThrottle.THROTTLE_RATES, "geocode", "2/hour")
        with respx.mock:
            respx.get(PHOTON).mock(
                return_value=httpx.Response(200, json=load_fixture("photon_dallas.json"))
            )
            assert client.get("/api/geocode", {"q": "Dallas"}).status_code == 200
            assert client.get("/api/geocode", {"q": "Dallas"}).status_code == 200
            response = client.get("/api/geocode", {"q": "Dallas"})
        error_of(response, 429, "rate_limited")
        assert int(response["Retry-After"]) > 0


class TestPlanValidation:
    def post(self, client, **overrides):
        body = {**PLAN_BODY, **overrides}
        return client.post("/api/plan", body, format="json")

    @pytest.mark.parametrize(
        ("overrides", "field"),
        [
            ({"load_weight_lb": 0}, "load_weight_lb"),
            ({"load_weight_lb": 80001}, "load_weight_lb"),
            ({"load_weight_lb": 1.5}, "load_weight_lb"),
            ({"interval_miles": 30}, "interval_miles"),
            ({"departure_local": "2026-12-07 06:00"}, "departure_local"),
            ({"departure_local": "2026-12-07T06:00:00"}, "departure_local"),
            ({"origin": {"lat": 91, "lon": 0, "label": "x"}}, "origin.lat"),
            ({"origin": {"lat": 10, "lon": -181, "label": "x"}}, "origin.lon"),
            ({"destination": {"lat": 10, "lon": 10}}, "destination.label"),
            ({"apply_hos": "maybe"}, "apply_hos"),
        ],
    )
    def test_field_errors(self, client, frozen, overrides, field):
        response = self.post(client, **overrides)
        error = error_of(response, 400, "validation_error")
        assert field in error["details"] and isinstance(error["details"][field], list)

    def test_missing_fields_all_reported(self, client, frozen):
        error = error_of(client.post("/api/plan", {}, format="json"), 400, "validation_error")
        assert set(error["details"]) == {
            "origin", "destination", "departure_local", "load_weight_lb", "interval_miles",
        }  # fmt: skip

    def test_malformed_json(self, client):
        response = client.post("/api/plan", "{not json", content_type="application/json")
        error_of(response, 400, "validation_error")

    def test_points_must_be_one_mile_apart(self, client, frozen):
        near = {"lat": 32.7767, "lon": -96.7960, "label": "Next door"}
        error = error_of(self.post(client, destination=near), 400, "validation_error")
        assert "destination" in error["details"]

    def test_departure_window(self, client, frozen):
        past = error_of(
            self.post(client, departure_local="2026-12-06T10:30"), 400, "validation_error"
        )
        assert "departure_local" in past["details"]  # 16:30Z is 90 min ago
        far = error_of(
            self.post(client, departure_local="2026-12-14T00:00"), 400, "validation_error"
        )
        assert "departure_local" in far["details"]

    def test_dst_gap_is_a_validation_error(self, client):
        with time_machine.travel(datetime(2027, 3, 13, 12, 0, tzinfo=UTC), tick=False):
            error = error_of(
                self.post(client, departure_local="2027-03-14T02:30"), 400, "validation_error"
            )
        assert "does not exist" in error["details"]["departure_local"][0]

    @respx.mock
    def test_dst_ambiguous_time_uses_first_occurrence(self, client):
        mock_providers(respx.mock)
        with time_machine.travel(datetime(2026, 10, 31, 12, 0, tzinfo=UTC), tick=False):
            response = self.post(client, departure_local="2026-11-01T01:30")
        assert response.status_code == 200
        assert response.json()["inputs"]["departure_utc"] == "2026-11-01T06:30:00Z"  # CDT, UTC-5


class TestPlanUpstreamFailures:
    @pytest.mark.parametrize(
        ("valhalla", "status", "code"),
        [
            (httpx.Response(400, json={"error_code": 442, "error": "No path"}), 404, "no_route"),
            (httpx.Response(500), 502, "routing_unavailable"),
            (httpx.ReadTimeout("slow"), 504, "upstream_timeout"),
            (httpx.Response(200, json={"trip": {}}), 502, "routing_unavailable"),
        ],
    )
    def test_routing_failures(self, client, frozen, valhalla, status, code):
        with respx.mock:
            respx.post(VALHALLA).mock(
                side_effect=valhalla if isinstance(valhalla, Exception) else None,
                return_value=None if isinstance(valhalla, Exception) else valhalla,
            )
            error_of(client.post("/api/plan", PLAN_BODY, format="json"), status, code)

    @pytest.mark.parametrize(
        ("weather", "status", "code"),
        [
            (httpx.Response(429, json={"reason": "limit"}), 502, "weather_unavailable"),
            (httpx.ReadTimeout("slow"), 504, "upstream_timeout"),
        ],
    )
    def test_weather_failures_never_fall_back(self, client, frozen, weather, status, code):
        with respx.mock:
            respx.post(VALHALLA).mock(
                return_value=httpx.Response(200, json=load_fixture("valhalla_route.json"))
            )
            respx.get(OPEN_METEO).mock(
                side_effect=weather if isinstance(weather, Exception) else None,
                return_value=None if isinstance(weather, Exception) else weather,
            )
            error_of(client.post("/api/plan", PLAN_BODY, format="json"), status, code)

    def test_wrong_weather_units_are_rejected(self, client, frozen):
        def km_per_hour(request):
            response = fake_open_meteo(request)
            payload = response.json()
            blocks = payload if isinstance(payload, list) else [payload]
            for block in blocks:
                block["hourly_units"]["wind_speed_10m"] = "km/h"
            return httpx.Response(200, json=payload)

        with respx.mock:
            respx.post(VALHALLA).mock(
                return_value=httpx.Response(200, json=load_fixture("valhalla_route.json"))
            )
            respx.get(OPEN_METEO).mock(side_effect=km_per_hour)
            error_of(client.post("/api/plan", PLAN_BODY, format="json"), 502, "weather_unavailable")


class TestPlanHappyPath:
    @pytest.fixture
    def plan(self, client, frozen):
        with respx.mock as mock:
            mock_providers(mock)
            response = client.post("/api/plan", PLAN_BODY, format="json")
        assert response.status_code == 200, response.content
        return response.json()

    def test_top_level_shape(self, plan):
        assert set(plan) == {
            "inputs", "routes", "recommendation", "corridor", "heatmap_start_utc", "meta",
        }  # fmt: skip
        assert plan["inputs"] == {
            "origin": {**PLAN_BODY["origin"], "timezone": "America/Chicago"},
            "destination": {**PLAN_BODY["destination"], "timezone": "America/Chicago"},
            "departure_local": "2026-12-07T06:00",
            "departure_utc": "2026-12-07T12:00:00Z",
            "load_weight_lb": 42000,
            "gross_weight_lb": 77000,
            "interval_miles": 25,
            "apply_hos": True,
        }
        assert plan["heatmap_start_utc"] == "2026-12-07T12:00:00Z"
        assert plan["meta"] == {
            "routing_provider": "valhalla",
            "weather_provider": "open-meteo",
            "routes_requested": 3,
            "routes_returned": 3,
            "generated_at": "2026-12-06T18:00:00Z",
        }

    def test_routes_match_contract(self, plan):
        routes = plan["routes"]
        assert [r["id"] for r in routes] == ["A", "B", "C"]
        assert [r["provider_rank"] for r in routes] == [0, 1, 2]
        assert sorted(r["rank"] for r in routes) == [1, 2, 3]
        assert [r["is_recommended"] for r in routes].count(True) == 1
        for route in routes:
            assert set(route) == ROUTE_KEYS
            assert route["name"].startswith("via ")
            assert set(route["flags"]) == {"has_toll", "has_highway", "has_ferry"}
            assert route["geometry"]["type"] == "LineString"
            assert len(route["geometry"]["coordinates"]) <= 3000
            lon, lat = route["geometry"]["coordinates"][0]
            assert lon == pytest.approx(-96.797, abs=0.02) and lat == pytest.approx(
                32.7767, abs=0.02
            )
            assert route["departure_utc"] == "2026-12-07T12:00:00Z"
            assert route["trip_time_s"] == route["drive_time_s"]  # 55 miles: no HOS stop
            assert route["rest_stops"] == []
            assert route["arrival_timezone"] == "America/Chicago"

            summary = route["risk_summary"]
            assert set(summary) == {"miles_by_level", "average_risk", "max_level", "has_no_travel"}
            assert set(summary["miles_by_level"]) == LEVELS
            assert sum(summary["miles_by_level"].values()) == pytest.approx(
                route["distance_miles"], abs=0.3
            )

            assert route["track"]["step_s"] == 600
            points = route["track"]["points"]
            assert len(points) == -(-route["trip_time_s"] // 600) + 1
            assert points[-1] == route["geometry"]["coordinates"][-1]

    def test_checkpoints_match_contract(self, plan):
        for route in plan["routes"]:
            cps = route["checkpoints"]
            miles = [c["mile"] for c in cps]
            assert miles[0] == 0.0 and miles[-1] == route["distance_miles"]
            assert [c["is_destination"] for c in cps] == [False] * (len(cps) - 1) + [True]
            etas = [c["eta_utc"] for c in cps]
            assert etas == sorted(etas) and etas[0] == "2026-12-07T12:00:00Z"
            assert etas[-1] == route["arrival_utc"]
            for cp in cps:
                assert set(cp) == CHECKPOINT_KEYS
                assert set(cp["weather"]) == WEATHER_KEYS
                assert set(cp["risk"]) == RISK_KEYS
                assert cp["risk"]["level"] in LEVELS and 0 <= cp["risk"]["score"] <= 4
                assert [f["condition"] for f in cp["risk"]["factors"]] == ["wind", "rain", "snow"]
                for factor in cp["risk"]["factors"]:
                    assert set(factor) == {
                        "condition",
                        "value",
                        "unit",
                        "level",
                        "load_rule_applied",
                    }
                assert cp["timezone"] == "America/Chicago"
                assert cp["weather"]["description"] == "Overcast"

    def test_risk_classification_flows_through(self, plan):
        """Fake forecast: 30 mph wind (moderate, no load rule) with 0.3 in/hr rain at 6-hourly stamps."""
        for route in plan["routes"]:
            for cp in route["checkpoints"]:
                assert cp["weather"]["wind_mph"] == 30.0 and cp["weather"]["gust_mph"] == 41.5
                rain = cp["weather"]["rain_in_hr"]
                assert rain in (0.0, 0.3)
                assert cp["risk"]["level"] == ("high" if rain else "moderate")
                assert cp["risk"]["factors"][0]["load_rule_applied"] is False

    def test_recommendation_and_corridor(self, plan):
        rec = plan["recommendation"]
        assert set(rec) == {"route_id", "headline", "comparisons", "advisory", "advisory_message"}
        winner = next(r for r in plan["routes"] if r["is_recommended"])
        assert rec["route_id"] == winner["id"] and winner["rank"] == 1
        assert rec["headline"].startswith(f"Route {winner['id']} ({winner['name']})")
        assert len(rec["comparisons"]) == 2
        assert {c["route_id"] for c in rec["comparisons"]} == {"A", "B", "C"} - {winner["id"]}
        for c in rec["comparisons"]:
            assert set(c) == {"route_id", "decided_by", "detail"}
        corridor = plan["corridor"]
        assert set(corridor) == {"bounds", "lines"}
        assert set(corridor["bounds"]) == {"west", "south", "east", "north"}
        assert len(corridor["lines"]) == 3 and all(
            2 <= len(line) <= 200 for line in corridor["lines"]
        )
        b = corridor["bounds"]
        assert b["west"] < b["east"] and b["south"] < b["north"]

    def test_corridor_round_trips_into_heatmap(self, client, frozen, plan):
        with respx.mock as mock:
            mock.get(OPEN_METEO).mock(side_effect=fake_open_meteo)
            response = client.post(
                "/api/heatmap",
                {
                    "corridor": plan["corridor"],
                    "start_utc": plan["heatmap_start_utc"],
                    "load_weight_lb": 42000,
                },
                format="json",
            )
        assert response.status_code == 200, response.content

    @respx.mock
    def test_hos_long_trip_has_rest_stops(self, client, frozen):
        body = load_fixture("valhalla_route.json")
        for trip in [body["trip"], *(a["trip"] for a in body.get("alternates", []))]:
            trip["summary"]["time"] *= 20  # stretch to ~18 h of driving
            trip["summary"]["length"] *= 20
            for m in trip["legs"][0]["maneuvers"]:
                m["time"] *= 20
                m["length"] *= 20
        respx.post(VALHALLA).mock(return_value=httpx.Response(200, json=body))
        respx.get(OPEN_METEO).mock(side_effect=fake_open_meteo)
        plan = client.post("/api/plan", PLAN_BODY, format="json").json()
        route = plan["routes"][0]
        assert [s["type"] for s in route["rest_stops"]] == ["break", "rest"]
        stop = route["rest_stops"][0]
        assert set(stop) == {
            "type",
            "label",
            "mile",
            "lat",
            "lon",
            "start_utc",
            "end_utc",
            "timezone",
        }
        assert (
            stop["start_utc"] == "2026-12-07T20:00:00Z"
            and stop["end_utc"] == "2026-12-07T20:30:00Z"
        )
        assert route["trip_time_s"] == route["drive_time_s"] + 1800 + 36000
        off = client.post("/api/plan", {**PLAN_BODY, "apply_hos": False}, format="json").json()
        assert off["routes"][0]["rest_stops"] == []
        assert off["routes"][0]["trip_time_s"] == off["routes"][0]["drive_time_s"]


class TestHeatmap:
    CORRIDOR = {
        "bounds": {"west": -96.8, "south": 32.09, "east": -96.46, "north": 32.78},
        "lines": [[[-96.797, 32.7767], [-96.4689, 32.0954]]],
    }
    BODY = {"corridor": CORRIDOR, "start_utc": "2026-12-07T12:00:00Z", "load_weight_lb": 42000}

    @pytest.fixture
    def heatmap(self, client, frozen):
        with respx.mock as mock:
            route = mock.get(OPEN_METEO).mock(side_effect=fake_open_meteo)
            response = client.post("/api/heatmap", self.BODY, format="json")
            assert response.status_code == 200, response.content
            self.calls = route.call_count
        return response.json()

    def test_shape(self, heatmap, settings):
        assert set(heatmap) == {"start_utc", "times_utc", "grid", "layers", "meta"}
        assert len(heatmap["times_utc"]) == 49
        assert heatmap["times_utc"][0] == "2026-12-07T12:00:00Z"
        assert heatmap["times_utc"][-1] == "2026-12-09T12:00:00Z"
        grid = heatmap["grid"]
        assert set(grid) == {
            "projection",
            "bounds",
            "cols",
            "rows",
            "cell_size_m",
            "lons",
            "lats",
            "cells",
        }
        assert grid["projection"] == "EPSG:3857"
        assert len(grid["lons"]) == grid["cols"] and len(grid["lats"]) == grid["rows"]
        cells = grid["cells"]
        assert 0 < len(cells) <= settings.HEATMAP_MAX_CELLS and cells == sorted(set(cells))
        assert heatmap["meta"]["cells"] == len(cells) and heatmap["meta"]["frames"] == 49
        assert set(heatmap["layers"]) == {"risk", "wind_mph", "rain_in_hr", "snow_in_hr"}
        for name, scale in {
            "risk": 10,
            "wind_mph": 1,
            "rain_in_hr": 100,
            "snow_in_hr": 100,
        }.items():
            layer = heatmap["layers"][name]
            assert layer["scale"] == scale and set(layer) == {"scale", "unit", "values"}
            assert len(layer["values"]) == 49
            assert all(len(frame) == len(cells) for frame in layer["values"])
            assert all(isinstance(v, int) for frame in layer["values"] for v in frame)

    def test_values_follow_precipitation_semantics(self, heatmap):
        """Fake forecast rains 0.3 in on hours divisible by 6 (UTC). Frame T uses the sample at T+1h."""
        rain, wind, risk = (
            heatmap["layers"][k]["values"] for k in ("rain_in_hr", "wind_mph", "risk")
        )
        for frame, stamp in enumerate(heatmap["times_utc"]):
            hour_after = (int(stamp[11:13]) + 1) % 24
            expected_rain = 30 if hour_after % 6 == 0 else 0
            assert set(rain[frame]) == {expected_rain}
            assert set(wind[frame]) == {30}
            # 30 mph → 1.5; 0.3 in/hr rain (high) → 2.2 → score ×10
            assert set(risk[frame]) == ({22} if expected_rain else {15})

    def test_single_batched_request_for_small_corridor(self, heatmap):
        assert self.calls == 1

    @pytest.mark.parametrize(
        ("patch", "field"),
        [
            ({"start_utc": "2026-12-07T12:30:00Z"}, "start_utc"),
            ({"start_utc": "yesterday"}, "start_utc"),
            ({"load_weight_lb": 0}, "load_weight_lb"),
            ({"corridor": {**CORRIDOR, "lines": []}}, "corridor.lines"),
            ({"corridor": {**CORRIDOR, "lines": [CORRIDOR["lines"][0]] * 4}}, "corridor.lines"),
            ({"corridor": {**CORRIDOR, "lines": [[[-96.0, 32.0]] * 301]}}, "corridor.lines"),
            ({"corridor": {**CORRIDOR, "bounds": {"west": -130, "south": 30, "east": -60, "north": 40}}}, "corridor.bounds"),
            ({"corridor": {**CORRIDOR, "bounds": {"west": -100, "south": 0, "east": -90, "north": 45}}}, "corridor.bounds"),
            ({"corridor": {**CORRIDOR, "bounds": {"west": -90, "south": 30, "east": -100, "north": 40}}}, "corridor.bounds"),
        ],
    )  # fmt: skip
    def test_validation(self, client, frozen, patch, field):
        error = error_of(
            client.post("/api/heatmap", {**self.BODY, **patch}, format="json"),
            400,
            "validation_error",
        )
        assert any(key.startswith(field) for key in error["details"]), error["details"]

    @respx.mock
    def test_weather_failure(self, client, frozen):
        respx.get(OPEN_METEO).mock(return_value=httpx.Response(503))
        error_of(client.post("/api/heatmap", self.BODY, format="json"), 502, "weather_unavailable")

    @respx.mock
    def test_cell_cap_respected_for_a_long_corridor(self, client, frozen, settings):
        respx.get(OPEN_METEO).mock(side_effect=fake_open_meteo)
        body = {
            "corridor": {
                "bounds": {"west": -105.02, "south": 32.77, "east": -96.79, "north": 39.78},
                "lines": [[[-96.797, 32.7767], [-100.0, 36.0], [-104.99, 39.74]]],
            },
            "start_utc": "2026-12-07T12:00:00Z",
            "load_weight_lb": 80000,
        }
        data = client.post("/api/heatmap", body, format="json").json()
        assert 0 < data["meta"]["cells"] <= settings.HEATMAP_MAX_CELLS
        assert data["grid"]["cols"] <= 120 and data["grid"]["rows"] <= 120

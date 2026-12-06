from datetime import UTC, datetime, timedelta

import httpx
import pytest
import respx

from planner.domain import risk
from planner.providers import open_meteo, photon, valhalla
from planner.providers.errors import (
    NoRouteFound,
    ProviderTimeout,
    ProviderUnavailable,
    UnexpectedPayload,
)

from .helpers import UNITS, fake_open_meteo, load_fixture

VALHALLA = "https://valhalla1.openstreetmap.de/route"
OPEN_METEO = "https://api.open-meteo.com/v1/forecast"
PHOTON = "https://photon.komoot.io/api/"
DALLAS = (32.7767, -96.797)
CORSICANA = (32.0954, -96.4689)


class TestValhalla:
    def test_parses_recorded_response(self):
        routes = valhalla.parse_response(load_fixture("valhalla_route.json"))
        assert len(routes) == 3
        primary = routes[0]
        assert primary.distance_miles == pytest.approx(55.2852)
        assert primary.drive_time_s == pytest.approx(3288.986)
        assert primary.has_highway and not primary.has_toll and not primary.has_ferry
        assert primary.shape[0] == pytest.approx(DALLAS, abs=0.01)
        assert primary.shape[-1] == pytest.approx(CORSICANA, abs=0.01)
        assert primary.maneuvers[-1].end_shape_index == len(primary.shape) - 1
        assert sum(m.time_s for m in primary.maneuvers) == pytest.approx(
            primary.drive_time_s, rel=0.01
        )

    def test_polyline6_decode(self):
        # Google's reference polyline (precision 5) scaled: encode of (38.5, -120.2) at 1e6
        assert valhalla.decode_polyline6("_izlhA~rlgdF") == [(38.5, -120.2)]

    def test_gross_weight_conversion(self):
        assert valhalla.gross_weight_metric_tons(77_000) == 34.93

    @respx.mock
    def test_request_body_and_cache(self):
        route = respx.post(VALHALLA).mock(
            return_value=httpx.Response(200, json=load_fixture("valhalla_route.json"))
        )
        first = valhalla.fetch_routes(DALLAS, CORSICANA, 77_000)
        second = valhalla.fetch_routes(DALLAS, CORSICANA, 77_000)
        assert route.call_count == 1 and len(first) == len(second) == 3
        import json

        body = json.loads(route.calls[0].request.content)
        assert body["costing"] == "truck" and body["alternates"] == 2 and body["units"] == "miles"
        assert body["costing_options"]["truck"]["weight"] == 34.93
        assert body["directions_type"] == "instructions" and body["language"] == "en-US"
        assert "RouteCast" in route.calls[0].request.headers["user-agent"]
        valhalla.fetch_routes(DALLAS, CORSICANA, 60_000)  # different weight → different cache key
        assert route.call_count == 2

    @respx.mock
    def test_no_path_maps_to_no_route(self):
        respx.post(VALHALLA).mock(
            return_value=httpx.Response(
                400, json={"error_code": 442, "error": "No path could be found"}
            )
        )
        with pytest.raises(NoRouteFound) as exc:
            valhalla.fetch_routes(DALLAS, CORSICANA, 77_000)
        assert exc.value.code == "no_route" and exc.value.http_status == 404

    @respx.mock
    def test_other_400_is_unexpected(self):
        respx.post(VALHALLA).mock(
            return_value=httpx.Response(400, json={"error_code": 100, "error": "x"})
        )
        with pytest.raises(UnexpectedPayload) as exc:
            valhalla.fetch_routes(DALLAS, CORSICANA, 77_000)
        assert exc.value.code == "routing_unavailable"

    @respx.mock
    def test_malformed_payload(self):
        respx.post(VALHALLA).mock(return_value=httpx.Response(200, json={"trip": {"legs": []}}))
        with pytest.raises(UnexpectedPayload):
            valhalla.fetch_routes(DALLAS, CORSICANA, 77_000)


class TestHttpClient:
    @respx.mock
    def test_single_retry_on_5xx_then_unavailable(self):
        route = respx.post(VALHALLA).mock(return_value=httpx.Response(503, text="down"))
        with pytest.raises(ProviderUnavailable) as exc:
            valhalla.fetch_routes(DALLAS, CORSICANA, 77_000)
        assert route.call_count == 2 and exc.value.code == "routing_unavailable"

    @respx.mock
    def test_retry_recovers_from_transient_error(self):
        route = respx.post(VALHALLA).mock(
            side_effect=[
                httpx.ConnectError("boom"),
                httpx.Response(200, json=load_fixture("valhalla_route.json")),
            ]
        )
        assert len(valhalla.fetch_routes(DALLAS, CORSICANA, 77_000)) == 3
        assert route.call_count == 2

    @respx.mock
    def test_read_timeout_is_not_retried(self):
        route = respx.post(VALHALLA).mock(side_effect=httpx.ReadTimeout("slow"))
        with pytest.raises(ProviderTimeout) as exc:
            valhalla.fetch_routes(DALLAS, CORSICANA, 77_000)
        assert route.call_count == 1
        assert exc.value.http_status == 504 and exc.value.code == "upstream_timeout"

    @respx.mock
    def test_connection_failure_after_retry(self):
        respx.post(VALHALLA).mock(side_effect=httpx.ConnectError("refused"))
        with pytest.raises(ProviderUnavailable):
            valhalla.fetch_routes(DALLAS, CORSICANA, 77_000)

    @respx.mock
    def test_non_json_body(self):
        respx.post(VALHALLA).mock(return_value=httpx.Response(200, text="<html>"))
        with pytest.raises(UnexpectedPayload):
            valhalla.fetch_routes(DALLAS, CORSICANA, 77_000)


def fixture_window():
    times = load_fixture("open_meteo_3loc.json")[0]["hourly"]["time"]
    parse = lambda s: datetime.strptime(s, "%Y-%m-%dT%H:%M").replace(tzinfo=UTC)  # noqa: E731
    return parse(times[0]), parse(times[-1])


class TestOpenMeteo:
    def test_parses_recorded_response(self):
        start, end = fixture_window()
        payload = load_fixture("open_meteo_3loc.json")
        forecasts = [open_meteo.parse_location(e, start, end) for e in payload]
        assert len(forecasts) == 3
        f = forecasts[0]
        assert f.start == start and len(f) == 6
        assert all(isinstance(c, int) for c in f.weather_code)
        assert f.wind_mph == payload[0]["hourly"]["wind_speed_10m"]

    @pytest.mark.parametrize("var", ["wind_speed_10m", "rain", "temperature_2m", "snowfall"])
    def test_unit_mismatch_raises_rather_than_converting(self, var):
        start, end = fixture_window()
        entry = load_fixture("open_meteo_3loc.json")[0]
        entry["hourly_units"][var] = "km/h" if "wind" in var else "mm"
        with pytest.raises(UnexpectedPayload):
            open_meteo.parse_location(entry, start, end)

    def test_missing_values_and_wrong_window_raise(self):
        start, end = fixture_window()
        entry = load_fixture("open_meteo_3loc.json")[0]
        entry["hourly"]["rain"][2] = None
        with pytest.raises(UnexpectedPayload):
            open_meteo.parse_location(entry, start, end)
        with pytest.raises(UnexpectedPayload):
            open_meteo.parse_location(
                load_fixture("open_meteo_3loc.json")[0], start, end + timedelta(hours=1)
            )

    def test_rounding_to_005_degrees(self):
        assert open_meteo.round_coord((32.7767, -96.797)) == (32.8, -96.8)
        assert open_meteo.round_coord((32.774, -96.826)) == (32.75, -96.85)

    @respx.mock
    def test_request_parameters_and_single_location_object(self):
        route = respx.get(OPEN_METEO).mock(side_effect=fake_open_meteo)
        start = datetime(2026, 12, 7, 12, 0, tzinfo=UTC)
        out = open_meteo.fetch_forecasts([(32.8, -96.8)], start, start + timedelta(hours=3))
        assert list(out) == [(32.8, -96.8)] and len(out[(32.8, -96.8)]) == 4
        params = route.calls[0].request.url.params
        assert params["wind_speed_unit"] == "mph" and params["precipitation_unit"] == "inch"
        assert params["temperature_unit"] == "fahrenheit" and params["timezone"] == "GMT"
        assert (
            params["start_hour"] == "2026-12-07T12:00" and params["end_hour"] == "2026-12-07T15:00"
        )
        assert set(params["hourly"].split(",")) == {
            "wind_speed_10m",
            "wind_gusts_10m",
            "rain",
            "showers",
            "snowfall",
            "temperature_2m",
            "weather_code",
        }
        assert "apikey" not in params

    @respx.mock
    def test_batches_of_100_and_dedupe_and_cache(self):
        route = respx.get(OPEN_METEO).mock(side_effect=fake_open_meteo)
        start = datetime(2026, 12, 7, 12, 0, tzinfo=UTC)
        end = start + timedelta(hours=2)
        coords = [(round(30 + i * 0.05, 2), -100.0) for i in range(230)]
        out = open_meteo.fetch_forecasts(coords + coords[:50], start, end)  # duplicates dropped
        assert len(out) == 230 and route.call_count == 3
        sizes = sorted(len(c.request.url.params["latitude"].split(",")) for c in route.calls)
        assert sizes == [30, 100, 100]
        open_meteo.fetch_forecasts(coords, start, end)
        assert route.call_count == 3  # warm: nothing refetched
        open_meteo.fetch_forecasts(coords[:5], start, end + timedelta(hours=1))
        assert route.call_count == 4  # different window → different cache key

    @respx.mock
    def test_location_count_mismatch_and_http_error(self):
        start = datetime(2026, 12, 7, 12, 0, tzinfo=UTC)
        respx.get(OPEN_METEO).mock(return_value=httpx.Response(200, json=[{}]))
        with pytest.raises(UnexpectedPayload):
            open_meteo.fetch_forecasts([(1.0, 1.0), (2.0, 2.0)], start, start)
        respx.get(OPEN_METEO).mock(return_value=httpx.Response(429, json={"reason": "limit"}))
        with pytest.raises(ProviderUnavailable) as exc:
            open_meteo.fetch_forecasts([(3.0, 3.0)], start, start)
        assert exc.value.code == "weather_unavailable"

    def test_units_constant_matches_recorded_fixture(self):
        assert load_fixture("open_meteo_3loc.json")[0]["hourly_units"] == UNITS

    def test_risk_levels_use_parsed_forecast_values(self):
        start, end = fixture_window()
        f = open_meteo.parse_location(load_fixture("open_meteo_3loc.json")[0], start, end)
        assert risk.assess(f.wind_mph[0], f.rain_in[1], f.snow_in[1], 42_000).level in risk.LEVELS


class TestPhoton:
    def test_label_dedupes_and_orders(self):
        props = {"name": "Dallas", "city": "Dallas", "state": "Texas", "country": "United States"}
        assert photon.build_label(props) == "Dallas, Texas, United States"
        street = {
            "name": "Cafe",
            "street": "Main St",
            "housenumber": "12",
            "city": "Austin",
            "state": "Texas",
            "country": "United States",
        }
        assert photon.build_label(street) == "Cafe, 12 Main St, Austin, Texas, United States"

    def test_parses_recorded_response(self):
        places = photon.parse_places(load_fixture("photon_dallas.json"))
        assert places and places[0].label == "Dallas, Texas, United States"
        assert places[0].name == "Dallas"
        assert places[0].lat == pytest.approx(32.78, abs=0.1) and places[0].lon == pytest.approx(
            -96.8, abs=0.1
        )

    @respx.mock
    def test_search_params_and_cache_normalised_query(self):
        route = respx.get(PHOTON).mock(
            return_value=httpx.Response(200, json=load_fixture("photon_dallas.json"))
        )
        photon.search("Dallas", 3)
        photon.search("  dallas ", 3)
        assert route.call_count == 1
        params = route.calls[0].request.url.params
        assert params["q"] == "Dallas" and params["lat"] == "39.5" and params["lon"] == "-98.35"
        assert params["limit"] == "3"

    def test_malformed(self):
        with pytest.raises(UnexpectedPayload):
            photon.parse_places({"nope": 1})

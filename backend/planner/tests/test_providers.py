from __future__ import annotations

from datetime import UTC, datetime

import httpx
import pytest
import respx

from planner.providers import open_meteo, photon, valhalla
from planner.providers.errors import (
    NoRouteFoundError,
    ProviderTimeoutError,
    ProviderUnavailableError,
    UnexpectedPayloadError,
)

from .fake_upstream import VALHALLA_URL, load_fixture

DALLAS = (32.7767, -96.797)
CORSICANA = (32.0954, -96.4689)


def test_valhalla_fixture_parses_into_three_routes() -> None:
    routes = valhalla.parse_response(load_fixture("valhalla_route.json"))
    assert len(routes) == 3
    primary = routes[0]
    assert primary.distance_miles == pytest.approx(55.2852)
    assert primary.shape[0] == pytest.approx(DALLAS, abs=0.01)
    assert primary.shape[-1] == pytest.approx(CORSICANA, abs=0.01)
    assert primary.maneuvers[-1].end_shape_index == len(primary.shape) - 1
    assert primary.has_highway
    assert not primary.has_toll


def test_open_meteo_fixture_parses_and_asserts_units() -> None:
    entries = load_fixture("open_meteo_3loc.json")
    times = entries[0]["hourly"]["time"]
    start, end = (
        datetime.strptime(t, "%Y-%m-%dT%H:%M").replace(tzinfo=UTC) for t in (times[0], times[-1])
    )
    forecast = open_meteo.parse_location(entries[0], start, end)
    assert len(forecast) == len(times)
    assert forecast.wind_mph == entries[0]["hourly"]["wind_speed_10m"]
    entries[0]["hourly_units"]["wind_speed_10m"] = "km/h"
    with pytest.raises(UnexpectedPayloadError):
        open_meteo.parse_location(entries[0], start, end)


def test_photon_fixture_parses_into_labels() -> None:
    places = photon.parse_places(load_fixture("photon_dallas.json"))
    assert places[0].label == "Dallas, Texas, United States"
    labels = [p.label for p in photon.unique_by_label(places)]
    assert len(labels) == len(set(labels)) < len(places)
    assert labels[0] == places[0].label
    assert photon.build_label(
        {"name": "Cafe", "street": "Main St", "housenumber": "12", "city": "Austin"}
    ) == ("Cafe, 12 Main St, Austin")


@pytest.mark.parametrize(
    ("reply", "error"),
    [
        (httpx.Response(400, json={"error_code": 442, "error": "No path"}), NoRouteFoundError),
        (httpx.Response(400, json={"error_code": 100, "error": "bad"}), UnexpectedPayloadError),
        (httpx.Response(503), ProviderUnavailableError),
        (httpx.Response(200, text="<html>"), UnexpectedPayloadError),
        (httpx.Response(200, json={"trip": {"legs": []}}), UnexpectedPayloadError),
        (httpx.ReadTimeout("slow"), ProviderTimeoutError),
        (httpx.ConnectError("refused"), ProviderUnavailableError),
    ],
)
def test_valhalla_failures_map_to_typed_errors(
    reply: httpx.Response | Exception, error: type[Exception]
) -> None:
    with respx.mock:
        route = respx.post(VALHALLA_URL)
        if isinstance(reply, Exception):
            route.mock(side_effect=reply)
        else:
            route.mock(return_value=reply)
        with pytest.raises(error):
            valhalla.fetch_routes(DALLAS, CORSICANA, 77_000)


def test_transient_failure_is_retried_once_and_responses_are_cached() -> None:
    with respx.mock:
        route = respx.post(VALHALLA_URL).mock(
            side_effect=[
                httpx.ConnectError("blip"),
                httpx.Response(200, json=load_fixture("valhalla_route.json")),
            ]
        )
        assert len(valhalla.fetch_routes(DALLAS, CORSICANA, 77_000)) == 3
        assert len(valhalla.fetch_routes(DALLAS, CORSICANA, 77_000)) == 3
        assert route.call_count == 2

from __future__ import annotations

from collections.abc import Callable
from datetime import UTC, datetime
from typing import Any

import httpx
import pytest
import respx
from django.conf import settings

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


def test_photon_fixture_keeps_us_places_and_drops_duplicate_labels() -> None:
    payload = load_fixture("photon_dallas.json")
    payload["features"].append(
        {
            "geometry": {"coordinates": [2.35, 48.85]},
            "properties": {"name": "Dallas", "country": "France", "countrycode": "FR"},
        }
    )
    places = photon.parse_places(payload)
    assert places[0].label == "Dallas, Texas, United States"
    assert all("France" not in p.label for p in places)
    labels = [p.label for p in photon.unique_by_label(places)]
    assert len(labels) == len(set(labels)) < len(places)
    assert labels[0] == places[0].label
    assert photon.build_label(
        {"name": "Cafe", "street": "Main St", "housenumber": "12", "city": "Austin"}
    ) == ("Cafe, 12 Main St, Austin")


def _photon_feature(
    name: str, key: str, value: str, state: str, country_code: str = "US"
) -> dict[str, Any]:
    return {
        "geometry": {"coordinates": [-111.9, 40.8]},
        "properties": {
            "name": name,
            "osm_key": key,
            "osm_value": value,
            "state": state,
            "country": "United States" if country_code == "US" else "Elsewhere",
            "countrycode": country_code,
        },
    }


@respx.mock
def test_photon_search_lists_cities_towns_and_villages_first_in_photons_order() -> None:
    features = [
        _photon_feature("Salt Creek", "waterway", "stream", "Kansas"),
        _photon_feature("Salto", "place", "city", "Elsewhere", country_code="UY"),
        _photon_feature("Salt Hamlet", "place", "hamlet", "Utah"),
        _photon_feature("Salt Lake City", "place", "city", "Utah"),
        _photon_feature("Salt Creek", "waterway", "stream", "Kansas"),
        _photon_feature("Salt Dam", "waterway", "dam", "Kansas"),
        _photon_feature("Saltville", "place", "town", "Virginia"),
        _photon_feature("Salt Fork", "place", "village", "Ohio"),
    ]
    route = respx.get(f"{settings.PHOTON_URL}/api/").mock(
        return_value=httpx.Response(200, json={"features": features})
    )
    places = photon.search("Salt", 5)
    assert [p.name for p in places] == [
        "Salt Lake City",
        "Saltville",
        "Salt Fork",
        "Salt Creek",
        "Salt Hamlet",
    ]
    assert route.calls.last.request.url.params["limit"] == str(photon.PHOTON_MAX_LIMIT)


def _mutate_trip(change: Callable[[dict[str, Any]], None]) -> dict[str, Any]:
    payload = load_fixture("valhalla_route.json")
    change(payload["trip"])
    payload_out: dict[str, Any] = payload
    return payload_out


MALFORMED_TRIPS = {
    "no maneuvers": lambda t: t["legs"][0].update(maneuvers=[]),
    "negative time": lambda t: t["legs"][0]["maneuvers"][0].update(time=-1),
    "non-finite length": lambda t: t["legs"][0]["maneuvers"][0].update(length=float("inf")),
    "index out of range": lambda t: t["legs"][0]["maneuvers"][-1].update(end_shape_index=10**6),
    "indices out of order": lambda t: t["legs"][0]["maneuvers"][1].update(begin_shape_index=0),
    "missing flag": lambda t: t["summary"].pop("has_toll"),
    "non-boolean flag": lambda t: t["summary"].update(has_ferry="no"),
    "summary not an object": lambda t: t.update(summary=[]),
}


@pytest.mark.parametrize("change", MALFORMED_TRIPS.values(), ids=MALFORMED_TRIPS.keys())
def test_malformed_valhalla_trips_are_rejected(change: Callable[[dict[str, Any]], None]) -> None:
    with pytest.raises(UnexpectedPayloadError):
        valhalla.parse_response(_mutate_trip(change))


MALFORMED_WEATHER = {
    "units null": lambda e: e.update(hourly_units=None),
    "scalar series": lambda e: e["hourly"].update(wind_speed_10m=1.0),
    "null value": lambda e: e["hourly"]["rain"].__setitem__(2, None),
    "string value": lambda e: e["hourly"]["rain"].__setitem__(2, "0.1"),
    "hourly is a list": lambda e: e.update(hourly=[]),
    "entry is a list": None,
}


@pytest.mark.parametrize("name", MALFORMED_WEATHER)
def test_malformed_weather_payloads_are_rejected(name: str) -> None:
    entry = load_fixture("open_meteo_3loc.json")[0]
    times = entry["hourly"]["time"]
    start, end = (
        datetime.strptime(t, "%Y-%m-%dT%H:%M").replace(tzinfo=UTC) for t in (times[0], times[-1])
    )
    change = MALFORMED_WEATHER[name]
    if change is None:
        entry = []
    else:
        change(entry)
    with pytest.raises(UnexpectedPayloadError):
        open_meteo.parse_location(entry, start, end)


@pytest.mark.parametrize(
    "feature",
    [{"properties": [], "geometry": {"coordinates": [0, 0]}}, {"properties": {}, "geometry": 5}, 7],
)
def test_malformed_geocoding_payloads_are_rejected(feature: Any) -> None:
    with pytest.raises(UnexpectedPayloadError):
        photon.parse_places({"features": [feature]})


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

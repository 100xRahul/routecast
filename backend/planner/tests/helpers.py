"""Shared test helpers: fixture loading and a fake Open-Meteo server."""

from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import httpx

FIXTURES = Path(__file__).parent / "fixtures"
UNITS = {
    "time": "iso8601",
    "wind_speed_10m": "mp/h",
    "wind_gusts_10m": "mp/h",
    "rain": "inch",
    "showers": "inch",
    "snowfall": "inch",
    "temperature_2m": "°F",
    "weather_code": "wmo code",
}


def load_fixture(name: str) -> Any:
    return json.loads((FIXTURES / name).read_text())


def fake_open_meteo(request: httpx.Request) -> httpx.Response:
    """Deterministic forecast for whatever locations/window the code asks for.

    wind 30 mph (moderate) everywhere; 0.3 in rain stamped on every 6th hour.
    """
    params = request.url.params
    lats = params["latitude"].split(",")
    start = datetime.strptime(params["start_hour"], "%Y-%m-%dT%H:%M").replace(tzinfo=UTC)
    end = datetime.strptime(params["end_hour"], "%Y-%m-%dT%H:%M").replace(tzinfo=UTC)
    hours = int((end - start) / timedelta(hours=1)) + 1
    stamps = [start + timedelta(hours=h) for h in range(hours)]
    block = {
        "hourly_units": UNITS,
        "hourly": {
            "time": [s.strftime("%Y-%m-%dT%H:%M") for s in stamps],
            "wind_speed_10m": [30.0] * hours,
            "wind_gusts_10m": [41.5] * hours,
            "rain": [0.3 if s.hour % 6 == 0 else 0.0 for s in stamps],
            "showers": [0.0] * hours,
            "snowfall": [0.0] * hours,
            "temperature_2m": [48.2] * hours,
            "weather_code": [3] * hours,
        },
    }
    body: Any = [block for _ in lats] if len(lats) > 1 else block
    return httpx.Response(200, json=body)

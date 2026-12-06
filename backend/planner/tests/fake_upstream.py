from __future__ import annotations

import json
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import httpx

FIXTURES = Path(__file__).parent / "fixtures"
OPEN_METEO_UNITS = {
    "time": "iso8601",
    "wind_speed_10m": "mp/h",
    "wind_gusts_10m": "mp/h",
    "rain": "inch",
    "showers": "inch",
    "snowfall": "inch",
    "temperature_2m": "°F",
    "weather_code": "wmo code",
}
VALHALLA_URL = "https://valhalla1.openstreetmap.de/route"
OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"
PHOTON_URL = "https://photon.komoot.io/api/"


def load_fixture(name: str) -> Any:
    return json.loads((FIXTURES / name).read_text())


def fake_open_meteo(request: httpx.Request) -> httpx.Response:
    """30 mph wind everywhere; 0.3 in of rain stamped on every hour divisible by 6."""
    params = request.url.params
    start = datetime.strptime(params["start_hour"], "%Y-%m-%dT%H:%M").replace(tzinfo=UTC)
    end = datetime.strptime(params["end_hour"], "%Y-%m-%dT%H:%M").replace(tzinfo=UTC)
    stamps = [
        start + timedelta(hours=h) for h in range(int((end - start) / timedelta(hours=1)) + 1)
    ]
    count = len(stamps)
    block = {
        "hourly_units": OPEN_METEO_UNITS,
        "hourly": {
            "time": [s.strftime("%Y-%m-%dT%H:%M") for s in stamps],
            "wind_speed_10m": [30.0] * count,
            "wind_gusts_10m": [41.5] * count,
            "rain": [0.3 if s.hour % 6 == 0 else 0.0 for s in stamps],
            "showers": [0.0] * count,
            "snowfall": [0.0] * count,
            "temperature_2m": [48.2] * count,
            "weather_code": [3] * count,
        },
    }
    locations = len(params["latitude"].split(","))
    return httpx.Response(200, json=[block] * locations if locations > 1 else block)

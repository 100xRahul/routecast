from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime

LatLon = tuple[float, float]


@dataclass(frozen=True, slots=True)
class Maneuver:
    begin_shape_index: int
    end_shape_index: int
    time_s: float
    length_miles: float
    street_name: str | None


@dataclass(frozen=True, slots=True)
class RawRoute:
    shape: list[LatLon]
    maneuvers: list[Maneuver]
    distance_miles: float
    drive_time_s: float
    has_toll: bool
    has_highway: bool
    has_ferry: bool


@dataclass(frozen=True, slots=True)
class HourlyForecast:
    """Hourly series for one location; index 0 is ``start``, step one hour. SPEC §6."""

    start: datetime
    wind_mph: list[float]
    gust_mph: list[float]
    rain_in: list[float]
    showers_in: list[float]
    snow_in: list[float]
    temperature_f: list[float]
    weather_code: list[int]

    def __len__(self) -> int:
        return len(self.wind_mph)


@dataclass(frozen=True, slots=True)
class WeatherPoint:
    wind_mph: float
    gust_mph: float
    rain_in_hr: float
    snow_in_hr: float
    temperature_f: float
    weather_code: int

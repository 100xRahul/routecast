"""Plain domain types shared by providers, domain functions and services (no framework imports)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime

# A geographic position is always (lat, lon) inside the domain layer.
LatLon = tuple[float, float]


@dataclass(frozen=True, slots=True)
class Maneuver:
    """One routing maneuver: a slice of the route shape with its own drive time (SPEC §3.1)."""

    begin_shape_index: int
    end_shape_index: int
    time_s: float
    length_miles: float
    street_name: str | None


@dataclass(frozen=True, slots=True)
class RawRoute:
    """A truck route as returned by the routing provider, already parsed."""

    shape: list[LatLon]
    maneuvers: list[Maneuver]
    distance_miles: float
    drive_time_s: float
    has_toll: bool
    has_highway: bool
    has_ferry: bool


@dataclass(frozen=True, slots=True)
class HourlyForecast:
    """Hourly forecast for one (rounded) location. All lists share the same length.

    ``start`` is the UTC timestamp of index 0; step is exactly one hour (SPEC §6).
    Units: mph, inches, °F — asserted by the provider, never converted.
    """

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
    """Weather conditions that apply at one instant (SPEC §6.1)."""

    wind_mph: float
    gust_mph: float
    rain_in_hr: float
    snow_in_hr: float
    temperature_f: float
    weather_code: int

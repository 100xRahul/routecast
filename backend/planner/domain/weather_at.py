from __future__ import annotations

from datetime import datetime, timedelta

from .models import HourlyForecast, WeatherPoint
from .timeutil import floor_hour

HOUR = timedelta(hours=1)
NEARER_NEXT_HOUR_FROM = 0.5


class ForecastGapError(LookupError):
    pass


def required_window(first: datetime, last: datetime) -> tuple[datetime, datetime]:
    """SPEC §6.1: [floor(first), floor(last) + 1 h]."""
    return floor_hour(first), floor_hour(last) + HOUR


def weather_at(forecast: HourlyForecast, moment: datetime) -> WeatherPoint:
    """SPEC §6.1: interpolate instantaneous values; precipitation from the sample stamped h1."""
    h0 = floor_hour(moment)
    frac = (moment - h0) / HOUR
    i0 = int((h0 - forecast.start) / HOUR)
    i1 = i0 + 1
    if i0 < 0 or i1 >= len(forecast):
        raise ForecastGapError(moment.isoformat())

    def lerp(values: list[float]) -> float:
        return values[i0] + (values[i1] - values[i0]) * frac

    return WeatherPoint(
        wind_mph=lerp(forecast.wind_mph),
        gust_mph=lerp(forecast.gust_mph),
        rain_in_hr=forecast.rain_in[i1] + forecast.showers_in[i1],
        snow_in_hr=forecast.snow_in[i1],
        temperature_f=lerp(forecast.temperature_f),
        weather_code=forecast.weather_code[i1 if frac >= NEARER_NEXT_HOUR_FROM else i0],
    )

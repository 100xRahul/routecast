"""Which forecast hour applies at an ETA (SPEC §6.1)."""

from __future__ import annotations

from datetime import datetime, timedelta

from .models import HourlyForecast, WeatherPoint
from .timeutil import floor_hour

HOUR = timedelta(hours=1)


class ForecastGap(LookupError):
    """The forecast does not cover the requested instant."""


def required_window(first: datetime, last: datetime) -> tuple[datetime, datetime]:
    """Fetch window for ETAs in ``[first, last]``: ``[floor(first), floor(last) + 1 h]`` (§6.1)."""
    return floor_hour(first), floor_hour(last) + HOUR


def weather_at(forecast: HourlyForecast, moment: datetime) -> WeatherPoint:
    """Interpolated conditions at ``moment`` (§6.1).

    Wind/gust/temperature interpolate linearly between the surrounding hours; precipitation
    rates come from the sample stamped ``h1`` (sum over the hour containing ``moment``);
    the weather code is taken from the nearer hour.
    """
    h0 = floor_hour(moment)
    f = (moment - h0) / HOUR
    i0 = int((h0 - forecast.start) / HOUR)
    i1 = i0 + 1
    if i0 < 0 or i1 >= len(forecast):
        raise ForecastGap(f"forecast starting {forecast.start} does not cover {moment}")

    def lerp(values: list[float]) -> float:
        return values[i0] + (values[i1] - values[i0]) * f

    return WeatherPoint(
        wind_mph=lerp(forecast.wind_mph),
        gust_mph=lerp(forecast.gust_mph),
        rain_in_hr=forecast.rain_in[i1] + forecast.showers_in[i1],
        snow_in_hr=forecast.snow_in[i1],
        temperature_f=lerp(forecast.temperature_f),
        weather_code=forecast.weather_code[i1 if f >= 0.5 else i0],
    )

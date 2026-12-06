from datetime import UTC, datetime

import pytest

from planner.domain.models import HourlyForecast
from planner.domain.weather_at import ForecastGap, required_window, weather_at

T0 = datetime(2026, 12, 7, 12, 0, tzinfo=UTC)


def forecast() -> HourlyForecast:
    return HourlyForecast(
        start=T0,
        wind_mph=[10.0, 20.0, 40.0],
        gust_mph=[15.0, 25.0, 45.0],
        rain_in=[0.0, 0.2, 0.6],
        showers_in=[0.0, 0.05, 0.1],
        snow_in=[0.0, 1.0, 2.5],
        temperature_f=[30.0, 40.0, 50.0],
        weather_code=[1, 61, 75],
    )


def at(minute_offset: int):
    return weather_at(forecast(), datetime(2026, 12, 7, 12, minute_offset, tzinfo=UTC))


def test_wind_gust_temperature_interpolate_linearly():
    w = at(30)
    assert w.wind_mph == pytest.approx(15.0)
    assert w.gust_mph == pytest.approx(20.0)
    assert w.temperature_f == pytest.approx(35.0)
    assert at(15).wind_mph == pytest.approx(12.5)


def test_precipitation_is_the_sample_stamped_next_hour():
    for minute in (0, 1, 30, 59):
        w = at(minute)
        assert w.rain_in_hr == pytest.approx(0.25)  # rain[h1] + showers[h1]
        assert w.snow_in_hr == 1.0


def test_exactly_on_the_hour_uses_that_hour_for_wind_and_next_for_precip():
    w = weather_at(forecast(), datetime(2026, 12, 7, 13, 0, tzinfo=UTC))
    assert w.wind_mph == 20.0
    assert w.rain_in_hr == pytest.approx(0.7)
    assert w.snow_in_hr == 2.5


def test_weather_code_nearest_hour():
    assert at(29).weather_code == 1
    assert at(30).weather_code == 61  # tie goes to the later hour
    assert at(59).weather_code == 61


def test_non_utc_input_is_normalised():
    from datetime import timedelta, timezone

    cst = timezone(timedelta(hours=-6))
    w = weather_at(forecast(), datetime(2026, 12, 7, 6, 30, tzinfo=cst))
    assert w.wind_mph == pytest.approx(15.0)


def test_gap_raises():
    with pytest.raises(ForecastGap):
        weather_at(forecast(), datetime(2026, 12, 7, 14, 0, tzinfo=UTC))  # needs 15:00 sample
    with pytest.raises(ForecastGap):
        weather_at(forecast(), datetime(2026, 12, 7, 11, 59, tzinfo=UTC))


def test_required_window():
    first = datetime(2026, 12, 7, 12, 40, tzinfo=UTC)
    last = datetime(2026, 12, 8, 3, 5, tzinfo=UTC)
    assert required_window(first, last) == (
        datetime(2026, 12, 7, 12, 0, tzinfo=UTC),
        datetime(2026, 12, 8, 4, 0, tzinfo=UTC),
    )

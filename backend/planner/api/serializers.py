from __future__ import annotations

import re
from datetime import UTC, datetime, timedelta
from itertools import pairwise
from typing import Any

from rest_framework import serializers

from planner.domain import geo, heatmap_grid
from planner.domain.timeutil import NonexistentLocalTimeError, local_to_utc
from planner.services.heatmap import HeatmapRequest
from planner.services.plan import Place, PlanRequest
from planner.services.timezones import timezone_at

MIN_SEPARATION_MILES = 1.0
MAX_LOAD_LB = 80_000
INTERVALS_MILES = [10, 25, 50]
MAX_LINES = 3
MAX_LINE_VERTICES = 300
MAX_SPAN_LON = 60.0
MAX_SPAN_LAT = 40.0
MAX_LAT = 85.0
MAX_LON = 180.0
MAX_TOTAL_LINE_MILES = 9000.0
MAX_LABEL_CHARS = 200
MIN_QUERY_CHARS = 3
MAX_GEOCODE_LIMIT = 10
DEFAULT_GEOCODE_LIMIT = 6
MAX_PAST = timedelta(hours=1)
MAX_FUTURE = timedelta(days=7)
DEPARTURE_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$")
BAD_DEPARTURE_FORMAT = "Use the format YYYY-MM-DDTHH:MM (local time at the origin)."
DEPARTURE_IN_GAP = "This local time does not exist at the origin (DST gap)."
DEPARTURE_TOO_EARLY = "Departure cannot be more than 1 hour in the past."
DEPARTURE_TOO_LATE = "Departure must be within the next 7 days."
VERTEX_OUT_OF_RANGE = (
    "Each vertex must be [lon, lat] with lat within 85 degrees and lon within 180."
)
LINES_TOO_LONG = "The lines may total at most 9,000 miles."
SPAN_TOO_LARGE = "The lines may span at most 60 degrees of longitude and 40 of latitude."
NOT_ON_THE_HOUR = "start_utc must be on the hour."


class LocationSerializer(serializers.Serializer[dict[str, Any]]):
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lon = serializers.FloatField(min_value=-180, max_value=180)
    label = serializers.CharField(max_length=MAX_LABEL_CHARS)  # type: ignore[assignment]  # shadows Field.label; the wire name is fixed by API.md


class RulesQuerySerializer(serializers.Serializer[dict[str, Any]]):
    load_weight_lb = serializers.IntegerField(min_value=1, max_value=MAX_LOAD_LB, required=False)


class PlanRequestSerializer(serializers.Serializer[dict[str, Any]]):
    origin = LocationSerializer()
    destination = LocationSerializer()
    departure_local = serializers.CharField()
    load_weight_lb = serializers.IntegerField(min_value=1, max_value=MAX_LOAD_LB)
    interval_miles = serializers.ChoiceField(choices=INTERVALS_MILES)
    apply_hos = serializers.BooleanField(default=True)

    def validate_departure_local(self, value: str) -> str:
        if not DEPARTURE_PATTERN.match(value):
            raise serializers.ValidationError(BAD_DEPARTURE_FORMAT)
        try:
            datetime.fromisoformat(value)
        except ValueError:
            raise serializers.ValidationError(BAD_DEPARTURE_FORMAT) from None
        return value

    def _zones(self, attrs: dict[str, Any]) -> dict[str, str]:
        zones: dict[str, str] = {}
        errors: dict[str, list[str]] = {}
        for field in ("origin", "destination"):
            zone = timezone_at(attrs[field]["lat"], attrs[field]["lon"])
            if zone is None:
                errors[field] = ["Could not determine a time zone for this location."]
            else:
                zones[field] = zone
        if errors:
            raise serializers.ValidationError(errors)
        return zones

    def _departure_utc(self, attrs: dict[str, Any], origin_zone: str) -> datetime:
        try:
            departure = local_to_utc(datetime.fromisoformat(attrs["departure_local"]), origin_zone)
        except NonexistentLocalTimeError:
            raise serializers.ValidationError({"departure_local": [DEPARTURE_IN_GAP]}) from None
        now = datetime.now(UTC)
        if departure < now - MAX_PAST:
            raise serializers.ValidationError({"departure_local": [DEPARTURE_TOO_EARLY]})
        if departure > now + MAX_FUTURE:
            raise serializers.ValidationError({"departure_local": [DEPARTURE_TOO_LATE]})
        return departure

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        zones = self._zones(attrs)
        origin, destination = attrs["origin"], attrs["destination"]
        separation = geo.haversine_miles(
            (origin["lat"], origin["lon"]), (destination["lat"], destination["lon"])
        )
        if separation < MIN_SEPARATION_MILES:
            raise serializers.ValidationError(
                {"destination": ["Origin and destination must be at least 1 mile apart."]}
            )
        if separation > geo.MAX_TRIP_MILES:
            message = (
                f"Origin and destination are {separation:,.0f} mi apart. "
                f"Trips can be at most {geo.MAX_TRIP_MILES:,.0f} mi apart in a straight line."
            )
            raise serializers.ValidationError({"destination": [message]})
        attrs["zones"] = zones
        attrs["departure_utc"] = self._departure_utc(attrs, zones["origin"])
        return attrs

    def to_request(self) -> PlanRequest:
        v = self.validated_data
        zones = v["zones"]
        return PlanRequest(
            origin=Place(**v["origin"], timezone=zones["origin"]),
            destination=Place(**v["destination"], timezone=zones["destination"]),
            departure_local=v["departure_local"],
            departure_utc=v["departure_utc"],
            load_weight_lb=v["load_weight_lb"],
            interval_miles=int(v["interval_miles"]),
            apply_hos=v["apply_hos"],
        )


class LonLatField(serializers.ListField):
    child = serializers.FloatField()

    def __init__(self, **kwargs: Any) -> None:
        super().__init__(min_length=2, max_length=2, **kwargs)

    def to_internal_value(self, data: Any) -> list[float]:
        lon, lat = super().to_internal_value(data)
        if abs(lon) > MAX_LON or abs(lat) > MAX_LAT:
            raise serializers.ValidationError(VERTEX_OUT_OF_RANGE)
        return [lon, lat]


class CorridorSerializer(serializers.Serializer[dict[str, Any]]):
    lines = serializers.ListField(
        child=serializers.ListField(
            child=LonLatField(), min_length=2, max_length=MAX_LINE_VERTICES
        ),
        min_length=1,
        max_length=MAX_LINES,
    )

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        lines = [[(lat, lon) for lon, lat in line] for line in attrs["lines"]]
        total_miles = sum(geo.haversine_miles(a, b) for line in lines for a, b in pairwise(line))
        if total_miles > MAX_TOTAL_LINE_MILES:
            raise serializers.ValidationError(LINES_TOO_LONG)
        box = heatmap_grid.lines_bounds(lines)
        if box.east - box.west > MAX_SPAN_LON or box.north - box.south > MAX_SPAN_LAT:
            raise serializers.ValidationError(SPAN_TOO_LARGE)
        return attrs


class HeatmapRequestSerializer(serializers.Serializer[dict[str, Any]]):
    corridor = CorridorSerializer()
    start_utc = serializers.DateTimeField()
    load_weight_lb = serializers.IntegerField(min_value=1, max_value=MAX_LOAD_LB)

    def validate_start_utc(self, value: datetime) -> datetime:
        if value.minute or value.second or value.microsecond:
            raise serializers.ValidationError(NOT_ON_THE_HOUR)
        return value.astimezone(UTC)

    def to_request(self) -> HeatmapRequest:
        v = self.validated_data
        return HeatmapRequest(
            lines=[[(lat, lon) for lon, lat in line] for line in v["corridor"]["lines"]],
            start_utc=v["start_utc"],
            load_weight_lb=v["load_weight_lb"],
        )


class GeocodeQuerySerializer(serializers.Serializer[dict[str, Any]]):
    q = serializers.CharField(min_length=MIN_QUERY_CHARS, trim_whitespace=True)
    limit = serializers.IntegerField(
        min_value=1, max_value=MAX_GEOCODE_LIMIT, default=DEFAULT_GEOCODE_LIMIT
    )

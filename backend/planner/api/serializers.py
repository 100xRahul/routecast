"""Request validation (SPEC §2, API.md). Produces domain request objects."""

from __future__ import annotations

from datetime import UTC, datetime, timedelta
from typing import Any

from rest_framework import serializers

from planner.domain import geo, heatmap_grid
from planner.domain.timeutil import NonexistentLocalTime, local_to_utc
from planner.services.heatmap import HeatmapRequest
from planner.services.plan import Place, PlanRequest
from planner.services.timezones import timezone_at

MIN_SEPARATION_MILES = 1.0
MAX_LOAD_LB = 80_000
MAX_LINES = 3
MAX_LINE_VERTICES = 300
MAX_SPAN_LON = 60.0
MAX_SPAN_LAT = 40.0
_DEPARTURE_FORMAT = "%Y-%m-%dT%H:%M"


class LocationSerializer(serializers.Serializer):
    lat = serializers.FloatField(min_value=-90, max_value=90)
    lon = serializers.FloatField(min_value=-180, max_value=180)
    label = serializers.CharField(max_length=200)


class PlanRequestSerializer(serializers.Serializer):
    origin = LocationSerializer()
    destination = LocationSerializer()
    departure_local = serializers.CharField()
    load_weight_lb = serializers.IntegerField(min_value=1, max_value=MAX_LOAD_LB)
    interval_miles = serializers.ChoiceField(choices=[10, 25, 50])
    apply_hos = serializers.BooleanField(default=True)

    def validate_departure_local(self, value: str) -> str:
        try:
            datetime.strptime(value, _DEPARTURE_FORMAT)
        except ValueError as exc:
            raise serializers.ValidationError(
                "Use the format YYYY-MM-DDTHH:MM (local time at the origin)."
            ) from exc
        return value

    def validate(self, attrs: dict[str, Any]) -> dict[str, Any]:
        errors: dict[str, list[str]] = {}
        zones: dict[str, str] = {}
        for field in ("origin", "destination"):
            loc = attrs[field]
            zone = timezone_at(loc["lat"], loc["lon"])
            if zone is None:
                errors[field] = ["Could not determine a time zone for this location."]
            else:
                zones[field] = zone
        if errors:
            raise serializers.ValidationError(errors)

        o, d = attrs["origin"], attrs["destination"]
        if geo.haversine_miles((o["lat"], o["lon"]), (d["lat"], d["lon"])) < MIN_SEPARATION_MILES:
            raise serializers.ValidationError(
                {"destination": ["Origin and destination must be at least 1 mile apart."]}
            )

        naive = datetime.strptime(attrs["departure_local"], _DEPARTURE_FORMAT)
        try:
            departure_utc = local_to_utc(naive, zones["origin"])
        except NonexistentLocalTime:
            raise serializers.ValidationError(
                {
                    "departure_local": [
                        "This local time does not exist at the origin (daylight-saving gap). "
                        "Choose a different time."
                    ]
                }
            ) from None
        now = datetime.now(UTC)
        if departure_utc < now - timedelta(hours=1):
            raise serializers.ValidationError(
                {"departure_local": ["Departure cannot be more than 1 hour in the past."]}
            )
        if departure_utc > now + timedelta(days=7):
            raise serializers.ValidationError(
                {"departure_local": ["Departure must be within the next 7 days."]}
            )
        attrs["_zones"] = zones
        attrs["_departure_utc"] = departure_utc
        return attrs

    def to_request(self) -> PlanRequest:
        v = self.validated_data
        zones = v["_zones"]
        return PlanRequest(
            origin=Place(
                v["origin"]["lat"],
                v["origin"]["lon"],
                v["origin"]["label"].strip(),
                zones["origin"],
            ),
            destination=Place(
                v["destination"]["lat"],
                v["destination"]["lon"],
                v["destination"]["label"].strip(),
                zones["destination"],
            ),
            departure_local=v["departure_local"],
            departure_utc=v["_departure_utc"],
            load_weight_lb=v["load_weight_lb"],
            interval_miles=int(v["interval_miles"]),
            apply_hos=v["apply_hos"],
        )


class BoundsSerializer(serializers.Serializer):
    west = serializers.FloatField(min_value=-180, max_value=180)
    south = serializers.FloatField(min_value=-90, max_value=90)
    east = serializers.FloatField(min_value=-180, max_value=180)
    north = serializers.FloatField(min_value=-90, max_value=90)

    def validate(self, attrs: dict[str, float]) -> dict[str, float]:
        if attrs["east"] <= attrs["west"] or attrs["north"] <= attrs["south"]:
            raise serializers.ValidationError("east/north must be greater than west/south.")
        if (
            attrs["east"] - attrs["west"] > MAX_SPAN_LON
            or attrs["north"] - attrs["south"] > MAX_SPAN_LAT
        ):
            raise serializers.ValidationError(
                f"Bounds may span at most {MAX_SPAN_LON:g}° of longitude "
                f"and {MAX_SPAN_LAT:g}° of latitude."
            )
        return attrs


class LonLatField(serializers.ListField):
    child = serializers.FloatField()

    def __init__(self, **kwargs: Any):
        super().__init__(min_length=2, max_length=2, **kwargs)

    def to_internal_value(self, data: Any) -> list[float]:
        lon, lat = super().to_internal_value(data)
        if not (-180 <= lon <= 180 and -90 <= lat <= 90):
            raise serializers.ValidationError("Coordinates must be [lon, lat] within valid ranges.")
        return [lon, lat]


class CorridorSerializer(serializers.Serializer):
    bounds = BoundsSerializer()
    lines = serializers.ListField(
        child=serializers.ListField(
            child=LonLatField(), min_length=2, max_length=MAX_LINE_VERTICES
        ),
        min_length=1,
        max_length=MAX_LINES,
    )


class HeatmapRequestSerializer(serializers.Serializer):
    corridor = CorridorSerializer()
    start_utc = serializers.DateTimeField()
    load_weight_lb = serializers.IntegerField(min_value=1, max_value=MAX_LOAD_LB)

    def validate_start_utc(self, value: datetime) -> datetime:
        value = value.astimezone(UTC)
        if value.minute or value.second or value.microsecond:
            raise serializers.ValidationError("start_utc must be on the hour.")
        return value

    def to_request(self) -> HeatmapRequest:
        v = self.validated_data
        b = v["corridor"]["bounds"]
        return HeatmapRequest(
            bounds=heatmap_grid.Bounds(b["west"], b["south"], b["east"], b["north"]),
            lines=[[(lat, lon) for lon, lat in line] for line in v["corridor"]["lines"]],
            start_utc=v["start_utc"],
            load_weight_lb=v["load_weight_lb"],
        )


class GeocodeQuerySerializer(serializers.Serializer):
    q = serializers.CharField(min_length=3, trim_whitespace=True)
    limit = serializers.IntegerField(min_value=1, max_value=10, default=6)

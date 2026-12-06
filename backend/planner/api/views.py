from __future__ import annotations

from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from planner.domain import geo
from planner.providers import photon
from planner.services import heatmap as heatmap_service
from planner.services import plan as plan_service
from planner.services.rules import build_rules
from planner.services.timezones import timezone_at

from .serializers import (
    GeocodeQuerySerializer,
    HeatmapRequestSerializer,
    PlanRequestSerializer,
    RulesQuerySerializer,
)


class PublicView(APIView):
    authentication_classes = ()
    permission_classes = ()


class ThrottledView(PublicView):
    throttle_classes = (ScopedRateThrottle,)


class HealthView(PublicView):
    def get(self, _request: Request) -> Response:
        return Response({"status": "ok", "limits": {"max_trip_miles": round(geo.MAX_TRIP_MILES)}})


class GeocodeView(ThrottledView):
    throttle_scope = "geocode"

    def get(self, request: Request) -> Response:
        params = GeocodeQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        places = photon.search(params.validated_data["q"], params.validated_data["limit"])
        results = [
            {
                "label": place.label,
                "name": place.name,
                "lat": place.lat,
                "lon": place.lon,
                "timezone": zone,
            }
            for place in places
            if (zone := timezone_at(place.lat, place.lon))
        ]
        return Response({"results": results})


class RulesView(ThrottledView):
    throttle_scope = "rules"

    def get(self, request: Request) -> Response:
        params = RulesQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        response = Response(build_rules(params.validated_data.get("load_weight_lb")))
        response["Cache-Control"] = "public, max-age=3600"
        return response


class PlanView(ThrottledView):
    throttle_scope = "plan"

    def post(self, request: Request) -> Response:
        serializer = PlanRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(plan_service.plan_trip(serializer.to_request()))


class HeatmapView(ThrottledView):
    throttle_scope = "heatmap"

    def post(self, request: Request) -> Response:
        serializer = HeatmapRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(heatmap_service.build_heatmap(serializer.to_request()))

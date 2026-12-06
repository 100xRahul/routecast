"""Thin views: validate → call service → serialise (AGENTS.md)."""

from __future__ import annotations

from typing import Any

from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView

from planner.providers import photon
from planner.services import heatmap as heatmap_service
from planner.services import plan as plan_service
from planner.services.timezones import timezone_at

from .serializers import GeocodeQuerySerializer, HeatmapRequestSerializer, PlanRequestSerializer


class _Base(APIView):
    authentication_classes: list[Any] = []
    permission_classes: list[Any] = []


class HealthView(_Base):
    def get(self, request: Request) -> Response:
        return Response({"status": "ok"})


class GeocodeView(_Base):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "geocode"

    def get(self, request: Request) -> Response:
        params = GeocodeQuerySerializer(data=request.query_params)
        params.is_valid(raise_exception=True)
        places = photon.search(params.validated_data["q"], params.validated_data["limit"])
        results = []
        for place in places:
            zone = timezone_at(place.lat, place.lon)
            if zone is None:  # a place we cannot attach a zone to is unusable for planning
                continue
            results.append(
                {
                    "label": place.label,
                    "name": place.name,
                    "lat": place.lat,
                    "lon": place.lon,
                    "timezone": zone,
                }
            )
        return Response({"results": results})


class PlanView(_Base):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "plan"

    def post(self, request: Request) -> Response:
        serializer = PlanRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(plan_service.plan_trip(serializer.to_request()))


class HeatmapView(_Base):
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "heatmap"

    def post(self, request: Request) -> Response:
        serializer = HeatmapRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        return Response(heatmap_service.build_heatmap(serializer.to_request()))

from __future__ import annotations

import logging
from typing import Any

from django.http import HttpRequest, JsonResponse
from rest_framework import exceptions as drf
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

from planner.providers.errors import ProviderError

logger = logging.getLogger("planner.api")

INTERNAL_ERROR = ("internal_error", "Something went wrong on our side. Please try again.")
FIXED_ERRORS: dict[type[Exception], tuple[str, str]] = {
    drf.ParseError: ("validation_error", "Request body must be valid JSON."),
    drf.NotFound: ("not_found", "Not found."),
    drf.MethodNotAllowed: ("method_not_allowed", "Method not allowed."),
    drf.UnsupportedMediaType: (
        "unsupported_media_type",
        "Send the request body as application/json.",
    ),
}


def envelope(code: str, message: str, details: dict[str, Any] | None = None) -> dict[str, Any]:
    body: dict[str, Any] = {"code": code, "message": message}
    if details is not None:
        body["details"] = details
    return {"error": body}


def flatten_errors(detail: Any, prefix: str = "") -> dict[str, list[str]]:
    """DRF nested error structure to ``{"field.sub": [messages]}``."""
    if isinstance(detail, dict):
        flat: dict[str, list[str]] = {}
        for key, value in detail.items():
            nested = (
                prefix if key == "non_field_errors" and prefix else f"{prefix}.{key}".lstrip(".")
            )
            flat.update(flatten_errors(value, nested))
        return flat
    if isinstance(detail, list) and all(isinstance(v, str) for v in detail):
        return {prefix or "non_field_errors": [str(v) for v in detail]}
    if isinstance(detail, list):
        flat = {}
        for index, value in enumerate(detail):
            flat.update(flatten_errors(value, f"{prefix}[{index}]"))
        return flat
    return {prefix or "non_field_errors": [str(detail)]}


def api_exception_handler(exc: Exception, context: dict[str, Any]) -> Response:
    if isinstance(exc, ProviderError):
        logger.warning("provider error code=%s detail=%s", exc.code, exc.detail)
        return Response(envelope(exc.code, exc.message, exc.details), status=exc.http_status)

    response = drf_exception_handler(exc, context)
    if response is None:
        logger.error("unhandled error", exc_info=exc)
        return Response(envelope(*INTERNAL_ERROR), status=500)

    if isinstance(exc, drf.ValidationError):
        response.data = envelope(
            "validation_error",
            "Some inputs are invalid. Please check the highlighted fields.",
            flatten_errors(exc.detail),
        )
    elif isinstance(exc, drf.Throttled):
        retry_after = response.headers.get("Retry-After", "60")
        message = f"Too many requests. Please retry in about {retry_after} seconds."
        response.data = envelope("rate_limited", message)
    else:
        code, message = FIXED_ERRORS.get(type(exc), ("error", str(exc)))
        response.data = envelope(code, message)
    return response


def not_found_view(request: HttpRequest, exception: Exception | None = None) -> JsonResponse:
    """Django's resolver passes ``exception`` by keyword; its system check binds two positionals."""
    del request, exception
    return JsonResponse(envelope("not_found", "Not found."), status=404)


def server_error_view(_request: HttpRequest) -> JsonResponse:
    return JsonResponse(envelope(*INTERNAL_ERROR), status=500)

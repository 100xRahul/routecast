"""Error envelope (API.md §Errors) for every non-2xx response."""

from __future__ import annotations

import logging
from typing import Any

from django.http import HttpRequest, JsonResponse
from rest_framework import exceptions as drf
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

from planner.providers.errors import ProviderError

logger = logging.getLogger("planner.api")


def envelope(
    code: str, message: str, details: dict[str, list[str]] | None = None
) -> dict[str, Any]:
    body: dict[str, Any] = {"code": code, "message": message}
    if details is not None:
        body["details"] = details
    return {"error": body}


def _flatten(detail: Any, prefix: str = "") -> dict[str, list[str]]:
    """DRF error structure → ``{"field.sub": ["msg", …]}``."""
    out: dict[str, list[str]] = {}
    if isinstance(detail, dict):
        for key, value in detail.items():
            out.update(_flatten(value, f"{prefix}.{key}" if prefix else str(key)))
    elif isinstance(detail, list):
        if all(isinstance(v, (str, drf.ErrorDetail)) for v in detail):
            out[prefix or "non_field_errors"] = [str(v) for v in detail]
        else:
            for i, value in enumerate(detail):
                out.update(_flatten(value, f"{prefix}[{i}]" if prefix else f"[{i}]"))
    else:
        out[prefix or "non_field_errors"] = [str(detail)]
    return out


def api_exception_handler(exc: Exception, context: dict[str, Any]) -> Response | None:
    if isinstance(exc, ProviderError):
        logger.warning("provider error code=%s detail=%s", exc.code, exc.detail)
        return Response(envelope(exc.code, exc.message), status=exc.http_status)

    response = drf_exception_handler(exc, context)
    if response is None:
        logger.exception("unhandled error", exc_info=exc)
        return Response(
            envelope("internal_error", "Something went wrong on our side. Please try again."),
            status=500,
        )

    if isinstance(exc, drf.ValidationError):
        details = _flatten(exc.detail)
        response.data = envelope(
            "validation_error",
            "Some inputs are invalid. Please check the highlighted fields.",
            details,
        )
    elif isinstance(exc, drf.ParseError):
        response.data = envelope("validation_error", "Request body must be valid JSON.", {})
    elif isinstance(exc, drf.Throttled):
        wait = int(exc.wait) + 1 if exc.wait else 60
        response.data = envelope(
            "rate_limited", f"Too many requests. Please retry in about {wait} seconds."
        )
    elif isinstance(exc, drf.NotFound):
        response.data = envelope("not_found", "Not found.")
    elif isinstance(exc, drf.MethodNotAllowed):
        response.data = envelope("method_not_allowed", "Method not allowed.")
    elif isinstance(exc, drf.UnsupportedMediaType):
        response.data = envelope(
            "unsupported_media_type", "Send the request body as application/json."
        )
    else:
        response.data = envelope(getattr(exc, "default_code", "error"), str(exc.detail))
    return response


def not_found_view(request: HttpRequest, exception: Exception | None = None) -> JsonResponse:
    return JsonResponse(envelope("not_found", "Not found."), status=404)


def server_error_view(request: HttpRequest) -> JsonResponse:
    return JsonResponse(
        envelope("internal_error", "Something went wrong on our side. Please try again."),
        status=500,
    )

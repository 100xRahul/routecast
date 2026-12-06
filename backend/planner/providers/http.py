from __future__ import annotations

import logging
import time
from functools import cache
from typing import Any

import httpx
from django.conf import settings

from .errors import (
    ProviderTimeoutError,
    ProviderUnavailableError,
    UnexpectedPayloadError,
    UpstreamRateLimitedError,
)

logger = logging.getLogger("planner.http")

TIMEOUT = httpx.Timeout(connect=5.0, read=20.0, write=10.0, pool=5.0)
MAX_ATTEMPTS = 2
HTTP_SERVER_ERROR = 500
BODY_EXCERPT_CHARS = 500
HTTP_TOO_MANY_REQUESTS = 429
DEFAULT_RETRY_AFTER_S = 60


@cache
def get_client() -> httpx.Client:
    return httpx.Client(
        timeout=TIMEOUT,
        headers={"User-Agent": settings.USER_AGENT, "Accept": "application/json"},
        limits=httpx.Limits(max_connections=16, max_keepalive_connections=8),
    )


def _log(concern: str, method: str, url: str, status: object, started: float) -> None:
    logger.info(
        "upstream concern=%s method=%s url=%s status=%s latency_ms=%.0f",
        concern,
        method,
        url,
        status,
        (time.perf_counter() - started) * 1000,
    )


def _send(
    concern: str, method: str, url: str, params: dict[str, Any] | None, body: Any
) -> httpx.Response:
    """One retry on connection errors and 5xx, same provider only (SPEC §1)."""
    attempt = 0
    while True:
        attempt += 1
        last = attempt >= MAX_ATTEMPTS
        started = time.perf_counter()
        try:
            response = get_client().request(method, url, params=params, json=body)
        except httpx.ReadTimeout as exc:  # retrying would double a 20 s wait
            _log(concern, method, url, "timeout", started)
            raise ProviderTimeoutError(concern, str(exc)) from exc
        except httpx.TransportError as exc:
            _log(concern, method, url, type(exc).__name__, started)
            if not last:
                continue
            if isinstance(exc, httpx.TimeoutException):
                raise ProviderTimeoutError(concern, str(exc)) from exc
            raise ProviderUnavailableError(concern, str(exc)) from exc
        _log(concern, method, url, response.status_code, started)
        if response.status_code >= HTTP_SERVER_ERROR and not last:
            continue
        return response


def _retry_after_s(response: httpx.Response) -> int:
    value = response.headers.get("Retry-After", "")
    return int(value) if value.isdigit() and int(value) > 0 else DEFAULT_RETRY_AFTER_S


def request_json(
    concern: str,
    method: str,
    url: str,
    *,
    params: dict[str, Any] | None = None,
    json: Any = None,
    accept_statuses: tuple[int, ...] = (),
) -> tuple[int, Any]:
    response = _send(concern, method, url, params, json)
    if response.status_code == HTTP_TOO_MANY_REQUESTS:
        raise UpstreamRateLimitedError(
            concern, _retry_after_s(response), response.text[:BODY_EXCERPT_CHARS]
        )
    if not (response.is_success or response.status_code in accept_statuses):
        raise ProviderUnavailableError(
            concern, f"HTTP {response.status_code}: {response.text[:BODY_EXCERPT_CHARS]}"
        )
    try:
        return response.status_code, response.json()
    except ValueError as exc:
        raise UnexpectedPayloadError(concern, str(exc)) from exc

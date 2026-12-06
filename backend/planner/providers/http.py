"""The one shared outbound HTTP client (SPEC §1): timeouts, User-Agent, latency logging,
typed errors and a single same-provider retry on transient failures."""

from __future__ import annotations

import logging
import threading
import time
from typing import Any

import httpx
from django.conf import settings

from .errors import ProviderTimeout, ProviderUnavailable, UnexpectedPayload

logger = logging.getLogger("planner.http")

_TIMEOUT = httpx.Timeout(connect=5.0, read=20.0, write=10.0, pool=5.0)
_LABELS = {
    "routing": "The routing service",
    "weather": "The weather service",
    "geocoding": "The place-search service",
}
_client: httpx.Client | None = None
_lock = threading.Lock()


def get_client() -> httpx.Client:
    global _client
    with _lock:
        if _client is None:
            _client = httpx.Client(
                timeout=_TIMEOUT,
                headers={"User-Agent": settings.USER_AGENT, "Accept": "application/json"},
                limits=httpx.Limits(max_connections=16, max_keepalive_connections=8),
            )
        return _client


def request_json(
    concern: str,
    method: str,
    url: str,
    *,
    params: dict[str, Any] | None = None,
    json: Any = None,
    accept_statuses: tuple[int, ...] = (),
) -> tuple[int, Any]:
    """Perform a request and return ``(status, parsed_json)``.

    ``accept_statuses`` lists non-2xx statuses the caller handles itself (e.g. Valhalla's
    400 "no path"). Everything else non-2xx becomes :class:`ProviderUnavailable`.
    Retries once on connection errors and 5xx (same provider only).
    """
    label = _LABELS.get(concern, "An upstream service")
    last_error: Exception | None = None
    for attempt in (1, 2):
        started = time.perf_counter()
        try:
            response = get_client().request(method, url, params=params, json=json)
        except httpx.ReadTimeout as exc:  # not retried: would double a 20 s wait
            _log(concern, method, url, "timeout", started)
            raise ProviderTimeout(
                concern, f"{label} took too long to respond. Please try again.", detail=str(exc)
            ) from exc
        except httpx.TransportError as exc:
            _log(concern, method, url, type(exc).__name__, started)
            last_error = exc
            if attempt == 1:
                continue
            if isinstance(exc, httpx.TimeoutException):
                raise ProviderTimeout(
                    concern, f"{label} took too long to respond. Please try again.", detail=str(exc)
                ) from exc
            raise ProviderUnavailable(
                concern,
                f"{label} is currently unreachable. Please try again shortly.",
                detail=str(exc),
            ) from exc
        _log(concern, method, url, response.status_code, started)
        if response.status_code >= 500 and attempt == 1:
            last_error = None
            continue
        if response.is_success or response.status_code in accept_statuses:
            try:
                return response.status_code, response.json()
            except ValueError as exc:
                raise UnexpectedPayload(
                    concern, f"{label} returned an unreadable response.", detail=str(exc)
                ) from exc
        raise ProviderUnavailable(
            concern,
            f"{label} is currently unavailable (HTTP {response.status_code}). "
            "Please try again shortly.",
            detail=response.text[:500],
        )
    raise ProviderUnavailable(  # pragma: no cover - loop always returns or raises
        concern, f"{label} is currently unavailable.", detail=str(last_error)
    )


def _log(concern: str, method: str, url: str, status: object, started: float) -> None:
    logger.info(
        "upstream concern=%s method=%s url=%s status=%s latency_ms=%.0f",
        concern,
        method,
        url.split("?")[0],
        status,
        (time.perf_counter() - started) * 1000,
    )

from __future__ import annotations

from typing import Any

SERVICE_NAMES = {
    "routing": "routing service",
    "weather": "weather service",
    "geocoding": "place-search service",
}


class ProviderError(Exception):
    """Upstream failure; ``message`` is safe to show verbatim in the UI."""

    http_status = 502
    message_template = "The {service} is currently unavailable. Please try again shortly."
    details: dict[str, Any] | None = None

    def __init__(self, concern: str, detail: str = "") -> None:
        super().__init__(detail)
        self.concern = concern
        self.detail = detail

    @property
    def message(self) -> str:
        return self.message_template.format(service=SERVICE_NAMES[self.concern])

    @property
    def code(self) -> str:
        return f"{self.concern}_unavailable"


class ProviderUnavailableError(ProviderError):
    pass


class UnexpectedPayloadError(ProviderError):
    message_template = "The {service} returned an unexpected response."


class ProviderTimeoutError(ProviderError):
    http_status = 504
    message_template = "The {service} took too long to respond. Please try again."
    code = "upstream_timeout"


class NoRouteFoundError(ProviderError):
    http_status = 404
    message_template = "No truck route could be found between these two points."
    code = "no_route"

    def __init__(self, detail: str = "") -> None:
        super().__init__("routing", detail)


class TripTooLongError(ProviderError):
    """Valhalla ``error_code`` 154: the trip exceeds the server's configured distance limit."""

    http_status = 400
    message_template = "Origin and destination are too far apart for the routing service."
    code = "validation_error"

    def __init__(self, detail: str = "") -> None:
        super().__init__("routing", detail)
        self.details = {"destination": [self.message_template]}


class UpstreamRateLimitedError(ProviderError):
    """The upstream answered HTTP 429; surfaced as our own ``rate_limited``."""

    http_status = 429
    message_template = "The free {service}'s request limit was reached. Try again in a minute."
    code = "rate_limited"

    def __init__(self, concern: str, retry_after_s: int, detail: str = "") -> None:
        super().__init__(concern, detail)
        self.details = {"retry_after_s": retry_after_s}

"""Typed provider errors. ``message`` is safe to show verbatim in the UI (API.md §Errors)."""

from __future__ import annotations


class ProviderError(Exception):
    """Base class; carries the provider concern and a user-facing message."""

    http_status = 502
    code_suffix = "unavailable"

    def __init__(self, concern: str, message: str, *, detail: str = ""):
        super().__init__(detail or message)
        self.concern = concern  # "routing" | "weather" | "geocoding"
        self.message = message
        self.detail = detail

    @property
    def code(self) -> str:
        return f"{self.concern}_{self.code_suffix}"


class ProviderUnavailable(ProviderError):
    """Upstream returned an error status or could not be reached."""


class UnexpectedPayload(ProviderError):
    """Upstream answered but the payload is not what the contract expects."""


class ProviderTimeout(ProviderError):
    http_status = 504

    @property
    def code(self) -> str:
        return "upstream_timeout"


class NoRouteFound(ProviderError):
    http_status = 404

    def __init__(self, detail: str = ""):
        super().__init__(
            "routing",
            "No truck route could be found between these two points.",
            detail=detail,
        )

    @property
    def code(self) -> str:
        return "no_route"

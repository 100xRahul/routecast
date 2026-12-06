from __future__ import annotations

from collections.abc import Iterator

import httpcore
import pytest
from django.core.cache import cache


@pytest.fixture(autouse=True)
def clean_cache() -> Iterator[None]:
    cache.clear()
    yield
    cache.clear()


@pytest.fixture(autouse=True)
def no_network(monkeypatch: pytest.MonkeyPatch) -> None:
    """respx patches ``handle_request`` by name, so this guard only fires for unmocked calls."""

    def handle_request(_self: object, request: httpcore.Request) -> httpcore.Response:
        message = f"unmocked network call: {request.method!r} {request.url}"
        raise AssertionError(message)

    monkeypatch.setattr(httpcore.ConnectionPool, "handle_request", handle_request)

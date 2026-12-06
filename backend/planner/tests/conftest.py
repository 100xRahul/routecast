from __future__ import annotations

import pytest
from django.core.cache import cache


@pytest.fixture(autouse=True)
def _clean_cache():
    """Each test starts with an empty cache (also resets DRF throttle counters)."""
    cache.clear()
    yield
    cache.clear()


@pytest.fixture(autouse=True)
def _no_network(monkeypatch):
    """Tests must never reach a real provider; respx replaces this guard inside its context."""
    import httpcore

    def handle_request(self, request):  # respx matches patch targets by function name
        raise AssertionError(f"unmocked network call in test: {request.method} {request.url}")

    monkeypatch.setattr(httpcore.ConnectionPool, "handle_request", handle_request)

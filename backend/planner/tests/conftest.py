from __future__ import annotations

import pytest
from django.core.cache import cache


@pytest.fixture(autouse=True)
def _clean_cache():
    """Each test starts with an empty cache (also resets DRF throttle counters)."""
    cache.clear()
    yield
    cache.clear()

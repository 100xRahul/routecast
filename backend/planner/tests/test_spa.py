from __future__ import annotations

from pathlib import Path

import pytest
from django.test import Client
from pytest_django.fixtures import Settings

from config.spa import add_headers


@pytest.fixture
def dist(tmp_path: Path, settings: Settings) -> Path:
    (tmp_path / "index.html").write_text("<!doctype html><title>RouteCast</title>")
    settings.FRONTEND_DIST_DIR = tmp_path
    return tmp_path


@pytest.mark.usefixtures("dist")
def test_non_api_paths_get_the_app_shell() -> None:
    response = Client().get("/trip/anything?from=a&to=b")
    assert response.status_code == 200
    assert response["Cache-Control"] == "no-cache"
    assert b"RouteCast" in b"".join(response.streaming_content)  # type: ignore[attr-defined]


@pytest.mark.usefixtures("dist")
def test_unknown_api_paths_keep_the_error_envelope() -> None:
    response = Client().get("/api/nope")
    assert response.status_code == 404
    assert response["Content-Type"].startswith("application/json")
    assert response.json() == {"error": {"code": "not_found", "message": "Not found."}}


@pytest.mark.usefixtures("dist")
def test_csp_header_is_sent() -> None:
    csp = Client().get("/")["Content-Security-Policy"]
    assert "worker-src 'self' blob:" in csp
    assert "https://tiles.openfreemap.org" in csp


@pytest.mark.parametrize(
    ("url", "cache_control"),
    [("/index.html", "no-cache"), ("/sw.js", "no-cache"), ("/assets/index-AbC12345.js", None)],
)
def test_only_the_shell_and_service_worker_revalidate(url: str, cache_control: str | None) -> None:
    headers: dict[str, str] = {}
    add_headers(headers, "", url)
    assert headers.get("Cache-Control") == cache_control

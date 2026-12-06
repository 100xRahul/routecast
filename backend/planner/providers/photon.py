"""Photon geocoding provider (SPEC §1)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from django.conf import settings
from django.core.cache import cache

from .errors import UnexpectedPayload
from .http import request_json

CACHE_TTL_S = 24 * 3600  # SPEC §11
US_BIAS = {"lat": 39.5, "lon": -98.35}  # API.md §geocode


@dataclass(frozen=True, slots=True)
class Place:
    label: str
    name: str
    lat: float
    lon: float


def build_label(props: dict[str, Any]) -> str:
    """De-duplicated join of name, street+housenumber, city, state, country (API.md)."""
    street = " ".join(p for p in (props.get("housenumber"), props.get("street")) if p)
    parts = [props.get("name"), street, props.get("city"), props.get("state"), props.get("country")]
    seen: list[str] = []
    for part in parts:
        if part and part not in seen:
            seen.append(str(part))
    return ", ".join(seen)


def parse_places(payload: dict[str, Any]) -> list[Place]:
    try:
        places = []
        for feature in payload["features"]:
            props = feature["properties"]
            lon, lat = feature["geometry"]["coordinates"][:2]
            label = build_label(props)
            if not label:
                continue
            name = props.get("name") or props.get("street") or label.split(",")[0]
            places.append(Place(label=label, name=name, lat=float(lat), lon=float(lon)))
        return places
    except (KeyError, TypeError, ValueError) as exc:
        raise UnexpectedPayload(
            "geocoding",
            "The place-search service returned an unexpected response.",
            detail=repr(exc),
        ) from exc


def search(query: str, limit: int) -> list[Place]:
    """Autocomplete search biased toward the continental US. Cached 24 h by normalised query."""
    normalized = " ".join(query.lower().split())
    key = f"photon:{limit}:{normalized}"
    cached = cache.get(key)
    if cached is not None:
        return cached
    _, payload = request_json(
        "geocoding",
        "GET",
        f"{settings.PHOTON_URL}/api/",
        params={"q": query, "limit": limit, "lang": "en", **US_BIAS},
    )
    places = parse_places(payload)
    cache.set(key, places, CACHE_TTL_S)
    return places

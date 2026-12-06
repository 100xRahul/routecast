from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from django.conf import settings
from django.core.cache import cache

from .errors import UnexpectedPayloadError
from .http import request_json

CACHE_TTL_S = 24 * 3600
US_BIAS = {"lat": 39.5, "lon": -98.35}
US_COUNTRY_CODE = "US"
OVERFETCH_FACTOR = 3
PHOTON_MAX_LIMIT = 50


@dataclass(frozen=True, slots=True)
class Place:
    label: str
    name: str
    lat: float
    lon: float


def build_label(props: dict[str, Any]) -> str:
    street = " ".join(p for p in (props.get("housenumber"), props.get("street")) if p)
    parts = [props.get("name"), street, props.get("city"), props.get("state"), props.get("country")]
    return ", ".join(dict.fromkeys(str(p) for p in parts if p))


def parse_places(payload: Any) -> list[Place]:
    places = []
    try:
        for feature in payload["features"]:
            props = feature["properties"]
            lon, lat = feature["geometry"]["coordinates"][:2]
            if props.get("countrycode") != US_COUNTRY_CODE:
                continue
            label = build_label(props)
            if label:
                name = props.get("name") or props.get("street") or label.split(",")[0]
                places.append(Place(label, str(name), float(lat), float(lon)))
    except (KeyError, TypeError, ValueError, AttributeError, IndexError) as exc:
        raise UnexpectedPayloadError("geocoding", repr(exc)) from exc
    return places


def unique_by_label(places: list[Place]) -> list[Place]:
    first_by_label: dict[str, Place] = {}
    for place in places:
        first_by_label.setdefault(place.label, place)
    return list(first_by_label.values())


def search(query: str, limit: int) -> list[Place]:
    """SPEC §1, §2, §11: US places only; over-fetch, filter, de-duplicate, then cut to limit."""
    key = f"photon:{limit}:{' '.join(query.lower().split())}"
    cached: list[Place] | None = cache.get(key)
    if cached is not None:
        return cached
    _, payload = request_json(
        "geocoding",
        "GET",
        f"{settings.PHOTON_URL}/api/",
        params={
            "q": query,
            "limit": min(limit * OVERFETCH_FACTOR, PHOTON_MAX_LIMIT),
            "lang": "en",
            **US_BIAS,
        },
    )
    places = unique_by_label(parse_places(payload))[:limit]
    cache.set(key, places, CACHE_TTL_S)
    return places

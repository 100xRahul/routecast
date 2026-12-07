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
PHOTON_MAX_LIMIT = 50
SETTLEMENT_KEY = "place"
SETTLEMENT_VALUES = frozenset({"city", "town", "village"})


@dataclass(frozen=True, slots=True)
class Place:
    label: str
    name: str
    lat: float
    lon: float
    is_settlement: bool = False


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
                settlement = (
                    props.get("osm_key") == SETTLEMENT_KEY
                    and props.get("osm_value") in SETTLEMENT_VALUES
                )
                places.append(Place(label, str(name), float(lat), float(lon), settlement))
    except (KeyError, TypeError, ValueError, AttributeError, IndexError) as exc:
        raise UnexpectedPayloadError("geocoding", repr(exc)) from exc
    return places


def unique_by_label(places: list[Place]) -> list[Place]:
    first_by_label: dict[str, Place] = {}
    for place in places:
        first_by_label.setdefault(place.label, place)
    return list(first_by_label.values())


def search(query: str, limit: int) -> list[Place]:
    """
    SPEC §2: US places only, de-duplicated, cities, towns and villages first, then cut to limit.

    Photon is always asked for its maximum: a short prefix like "Salt" fills a smaller page with
    creeks and foreign places, so the city that belongs first would never be fetched.
    """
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
            "limit": PHOTON_MAX_LIMIT,
            "lang": "en",
            **US_BIAS,
        },
    )
    # A stable sort on one flag: each group keeps Photon's own order.
    ranked = sorted(
        unique_by_label(parse_places(payload)), key=lambda place: not place.is_settlement
    )
    places = ranked[:limit]
    cache.set(key, places, CACHE_TTL_S)
    return places

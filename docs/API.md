# RouteCast HTTP API (v1)

Base path: `/api`. JSON only. All instants are ISO-8601 UTC with `Z` (e.g.
`2026-12-07T12:00:00Z`). All IANA zones are strings like `America/Chicago`. Coordinates on the
wire as `{ "lat": number, "lon": number }` objects, **except** inside GeoJSON and compact arrays
where order is `[lon, lat]` (GeoJSON convention). Field names are `snake_case`.

Levels: `"low" | "moderate" | "high" | "severe" | "no_travel"`, index 0–4.

The frontend's `src/api/types.ts` must mirror this file exactly; the backend serializers must
produce exactly these shapes. Contract changes are made here first.

---

## Errors

Every non-2xx response:

```json
{ "error": { "code": "validation_error", "message": "Human-readable sentence.", "details": { "field": ["msg"] } } }
```

| HTTP | `code` | When |
|------|--------|------|
| 400 | `validation_error` | bad input (`details` = field → messages), including a trip longer than the routing limit (`details.destination`) and a plan needing more weather points than allowed (`details.interval_miles`, SPEC §6) |
| 404 | `no_route` | Valhalla found no route between the points |
| 429 | `rate_limited` | our throttle (include `Retry-After` header), or an upstream HTTP 429 (`details.retry_after_s`: whole seconds from the upstream `Retry-After`, else 60) |
| 502 | `routing_unavailable` / `weather_unavailable` / `geocoding_unavailable` | upstream error or unexpected payload |
| 504 | `upstream_timeout` | upstream timed out |

`message` must be safe to show verbatim in the UI.

---

## GET `/api/health`

`200 {"status": "ok", "limits": {"max_trip_miles": 932}}` — no upstream calls.
`limits.max_trip_miles` is the largest straight-line distance between origin and destination that
`/api/plan` accepts (SPEC §2); the form uses it to state the limit.

---

## GET `/api/geocode?q=<text>&limit=<1..10, default 6>`

`q` trimmed, length ≥ 3 (else 400). Biased toward the continental US (Photon `lat=39.5&lon=-98.35`).
Results are **US places only** (`countrycode == "US"`), de-duplicated by `label`, at most `limit`.
Cities, towns and villages come first, then every other match, each group in Photon's order, so a
short prefix such as "Salt" lists Salt Lake City before creeks and dams.

```json
{
  "results": [
    {
      "label": "Dallas, Texas, United States",
      "name": "Dallas",
      "lat": 32.7762719,
      "lon": -96.7968559,
      "timezone": "America/Chicago"
    }
  ]
}
```

`label` = de-duplicated join of name, street+housenumber (if any), city, state, country.

---

## GET `/api/rules?load_weight_lb=<1..80000, optional>`

Read-only risk thresholds, generated from the same constants the classifier uses, so clients
never copy them. Sent with `Cache-Control: public, max-age=3600`; throttled like geocode.
`load_weight_lb` is validated like `/api/plan` (integer, 1–80,000, else 400).

```json
{
  "load_weight_lb": 42000,
  "levels": ["low", "moderate", "high", "severe", "no_travel"],
  "conditions": {
    "wind": {
      "unit": "mph",
      "bands": [
        { "level": "low", "from": 0, "to": 25, "to_inclusive": false, "load_rule": false },
        { "level": "moderate", "from": 25, "to": 35, "to_inclusive": false, "load_rule": false },
        { "level": "severe", "from": 35, "to": 45, "to_inclusive": false, "load_rule": true },
        { "level": "no_travel", "from": 45, "to": null, "to_inclusive": false, "load_rule": true }
      ]
    },
    "rain": { "unit": "in/hr", "bands": [ "…same shape…" ] },
    "snow": { "unit": "in/hr", "bands": [ "…same shape…" ] }
  },
  "load_rules": [
    { "cargo_above_lb": 30000, "wind_from_mph": 45, "wind_to_mph": 55, "level": "no_travel", "applies": true },
    { "cargo_above_lb": 40000, "wind_from_mph": 35, "wind_to_mph": 45, "level": "severe", "applies": true }
  ]
}
```

- `bands` are the effective bands for the given cargo, ordered, with adjacent bands of the same
  level merged. `from` is inclusive; `to` is exclusive unless `to_inclusive` (rain and snow
  Severe, SPEC §7.1); `to: null` is open-ended. A value on a shared edge belongs to the first
  band that contains it (rain `1.00` is Severe, not No Travel).
- `load_rule` is true on a band whose level was raised by a load rule for this cargo.
- Without `load_weight_lb`, `load_weight_lb` is `null`, the bands are the base bands
  with `load_rule` false everywhere, and `applies` is false on every load rule.
- `load_rules[].applies` is true when the cargo is strictly above `cargo_above_lb` (SPEC §7.2).

---

## POST `/api/plan`

### Request

```json
{
  "origin":      { "lat": 32.7767, "lon": -96.797,   "label": "Dallas, Texas, United States" },
  "destination": { "lat": 39.7392, "lon": -104.9903, "label": "Denver, Colorado, United States" },
  "departure_local": "2026-12-07T06:00",
  "load_weight_lb": 42000,
  "interval_miles": 25,
  "apply_hos": true
}
```

### Response `200`

```json
{
  "inputs": {
    "origin": { "lat": 32.7767, "lon": -96.797, "label": "Dallas, Texas, United States", "timezone": "America/Chicago" },
    "destination": { "lat": 39.7392, "lon": -104.9903, "label": "Denver, Colorado, United States", "timezone": "America/Denver" },
    "departure_local": "2026-12-07T06:00",
    "departure_utc": "2026-12-07T12:00:00Z",
    "load_weight_lb": 42000,
    "gross_weight_lb": 77000,
    "interval_miles": 25,
    "apply_hos": true
  },
  "routes": [
    {
      "id": "A",
      "name": "via I-70 & I-35",
      "provider_rank": 0,
      "rank": 2,
      "is_recommended": false,
      "distance_miles": 888.5,
      "drive_time_s": 47575,
      "trip_time_s": 85375,
      "departure_utc": "2026-12-07T12:00:00Z",
      "arrival_utc": "2026-12-08T11:42:55Z",
      "arrival_timezone": "America/Denver",
      "flags": { "has_toll": true, "has_highway": true, "has_ferry": false },
      "geometry": { "type": "LineString", "coordinates": [[-96.797, 32.7767], [-96.80, 32.78]] },
      "checkpoints": [
        {
          "index": 0,
          "mile": 0.0,
          "window_start_mile": 0.0,
          "window_end_mile": 12.5,
          "lat": 32.7767,
          "lon": -96.797,
          "eta_utc": "2026-12-07T12:00:00Z",
          "timezone": "America/Chicago",
          "is_destination": false,
          "weather": {
            "wind_mph": 12.3,
            "gust_mph": 21.0,
            "rain_in_hr": 0.0,
            "snow_in_hr": 0.0,
            "temperature_f": 41.2,
            "weather_code": 3,
            "description": "Overcast"
          },
          "risk": {
            "level": "low",
            "level_index": 0,
            "score": 0.49,
            "factors": [
              { "condition": "wind", "value": 12.3, "unit": "mph",   "level": "low", "load_rule_applied": false },
              { "condition": "rain", "value": 0.0,  "unit": "in/hr", "level": "low", "load_rule_applied": false },
              { "condition": "snow", "value": 0.0,  "unit": "in/hr", "level": "low", "load_rule_applied": false }
            ],
            "drivers": [],
            "summary": "No significant weather"
          }
        }
      ],
      "rest_stops": [
        {
          "type": "break",
          "label": "30-min break",
          "mile": 470.2,
          "lat": 36.1, "lon": -100.2,
          "start_utc": "2026-12-07T20:00:00Z",
          "end_utc": "2026-12-07T20:30:00Z",
          "timezone": "America/Chicago"
        }
      ],
      "track": {
        "step_s": 600,
        "points": [[-96.797, 32.7767], [-96.85, 32.81]]
      },
      "risk_summary": {
        "miles_by_level": { "low": 700.0, "moderate": 150.0, "high": 38.5, "severe": 0.0, "no_travel": 0.0 },
        "average_risk": 0.256,
        "max_level": "high",
        "has_no_travel": false
      }
    }
  ],
  "recommendation": {
    "route_id": "B",
    "headline": "Route B (via US-287 & I-25) avoids all Severe weather and has the least weather exposure.",
    "comparisons": [
      { "route_id": "A", "decided_by": "severe_miles", "detail": "Route A: 25.0 Severe miles vs 0.0 on Route B" },
      { "route_id": "C", "decided_by": "trip_time_s",  "detail": "Same weather exposure; Route B is 42 min faster" }
    ],
    "advisory": null,
    "advisory_message": null
  },
  "corridor": {
    "bounds": { "west": -105.02, "south": 32.77, "east": -96.79, "north": 39.78 },
    "lines": [ [[-96.797, 32.7767], [-100.0, 36.0], [-104.99, 39.74]] ]
  },
  "heatmap_start_utc": "2026-12-07T12:00:00Z",
  "meta": {
    "routing_provider": "valhalla",
    "weather_provider": "open-meteo",
    "routes_requested": 3,
    "routes_returned": 3,
    "generated_at": "2026-12-06T18:00:00Z"
  }
}
```

Notes:
- `routes` are in provider order (`provider_rank` 0..n-1); `rank` is the recommendation rank (1 =
  best).
- `geometry` is simplified for display (Douglas–Peucker, ≤ ~3000 vertices per route, tolerance
  small enough that the line visibly follows the road at zoom 12).
- `checkpoints[*].mile` rounded to 0.1; weather values rounded: mph 0.1, in/hr 0.01, °F 0.1;
  `score` 0.01. Rounding happens at serialisation only — classification uses full precision.
- `track.points[i]` = truck position at `departure_utc + i * step_s`; the last point is the
  destination at `arrival_utc`.
- `rest_stops` is empty when `apply_hos` is false. `type`: `"break"` (30 min) | `"rest"` (10 h).
- `corridor.lines` = each route simplified to ≤ 200 vertices; pass `corridor.lines` back to
  `/api/heatmap` unchanged. `corridor.bounds` is for fitting the map only; the heatmap derives
  its own extent from the lines.
- `risk.summary` states the cause in plain language and does not repeat the level
  (e.g. `"Snowfall 1.4 in/hr"`, `"No significant weather"`).
- `advisory`: `null | "severe" | "no_travel"`; `advisory_message` is the user-facing sentence.
- `recommendation.comparisons[*].decided_by`: `"no_travel_miles" | "severe_miles" | "high_miles" |
  "average_risk" | "trip_time_s" | "provider_rank"`.

---

## POST `/api/heatmap`

### Request

```json
{
  "corridor": { "lines": [[[-96.797, 32.7767], [-104.99, 39.74]]] },
  "start_utc": "2026-12-07T12:00:00Z",
  "load_weight_lb": 42000
}
```

`start_utc` must be on the hour (use `heatmap_start_utc` from the plan). Validation: ≤ 3 lines,
≤ 300 vertices each, every vertex lat within ±85° and lon within ±180°, total line length
≤ 9,000 miles, derived span ≤ 60° lon × 40° lat. Violations are `400 validation_error`.

### Response `200`

```json
{
  "start_utc": "2026-12-07T12:00:00Z",
  "times_utc": ["2026-12-07T12:00:00Z", "2026-12-07T13:00:00Z"],
  "grid": {
    "projection": "EPSG:3857",
    "bounds": { "west": -105.52, "south": 32.27, "east": -96.29, "north": 40.28 },
    "cols": 34,
    "rows": 31,
    "cell_size_m": 31250.0,
    "lons": [-105.37],
    "lats": [40.15],
    "cells": [5, 6, 7, 40]
  },
  "layers": {
    "risk":       { "scale": 10,  "unit": "score", "values": [[3, 0, 12, 40]] },
    "wind_mph":   { "scale": 1,   "unit": "mph",   "values": [[18, 9, 30, 57]] },
    "rain_in_hr": { "scale": 100, "unit": "in/hr", "values": [[0, 0, 12, 0]] },
    "snow_in_hr": { "scale": 100, "unit": "in/hr", "values": [[0, 0, 0, 55]] }
  },
  "meta": { "cells": 4, "frames": 49, "generated_at": "2026-12-06T18:00:05Z" }
}
```

Notes:
- `times_utc` has exactly 49 entries (+0 … +48 h).
- `grid.bounds` are the **outer cell edges**; `lons` (length `cols`) / `lats` (length `rows`)
  are cell centres; rows are ordered **north → south**, uniform in Web Mercator y.
- `grid.cells` are flat row-major indices (`row * cols + col`) of corridor cells, ascending.
- `layers.<name>.values[frame][k]` is the integer value for `grid.cells[k]` at `times_utc[frame]`;
  real value = `int / scale`. `risk` is the continuous score (SPEC §7.4) × 10, range 0–40.

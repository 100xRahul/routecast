# RouteCast product and domain specification

Weather-aware truck routing. A dispatcher or driver enters origin, destination, departure time and
load weight; the app returns 3 truck routes, samples the forecast along each route at the truck's
ETA, classifies risk with the rules below, recommends the route with the least weather exposure, and
shows everything on a map with a 0–48 h corridor weather heatmap.

This document is the **source of truth** for domain behaviour. `docs/API.md` is the source of
truth for the HTTP contract. If code and these docs disagree, the docs win; if a doc is wrong,
fix the doc in the same change rather than silently diverging.

---

## 0. Principles

1. **Correctness and clarity over extra features.** Every number shown must be traceable to a
   documented rule.
2. **No fallbacks.** Exactly one provider per concern. No secondary providers, no synthesized
   routes, no mock/sample data at runtime, no silent defaults when an upstream fails. Upstream
   failure, including a payload that does not match the expected schema (empty maneuvers,
   non-finite numbers, missing fields, wrong types), → explicit, user-readable error (see
   API.md §Errors); nothing is repaired or defaulted. Test fixtures inside test
   suites are fine.
3. **UTC internally.** All instants are timezone-aware UTC in the backend and ISO-8601 `Z`
   strings on the wire. Local wall-clock times are a presentation concern, rendered with the
   IANA zone the API supplies.
4. **US units on the wire and in the UI:** miles, mph, inches/hour, °F, pounds.

## 1. Providers (one each, no fallbacks)

| Concern    | Provider                                   | Notes |
|------------|--------------------------------------------|-------|
| Routing    | Valhalla — `VALHALLA_URL` (default `https://valhalla1.openstreetmap.de`) | `costing: "truck"`, `alternates: 2` → up to 3 routes |
| Weather    | Open-Meteo forecast API — `OPEN_METEO_URL` (default `https://api.open-meteo.com/v1/forecast`), optional `OPEN_METEO_API_KEY` for the commercial endpoint | hourly, multi-location requests |
| Geocoding  | Photon — `PHOTON_URL` (default `https://photon.komoot.io`) | autocomplete, US places only (§2) |
| Timezones  | `timezonefinder` (offline Python library)  | IANA zone for any lat/lon |
| Basemap    | OpenFreeMap vector style `https://tiles.openfreemap.org/styles/positron` | keyless, MapLibre |

All outbound HTTP goes through one shared client with: explicit timeouts (connect 5 s, read
20 s), a descriptive `User-Agent` (`RouteCast/1.0 (+repo URL)`), structured logging of latency
and status, and mapping of failures to typed provider errors. No automatic retries to a
different provider. (A single retry on a transient network error/5xx to the *same* provider is
allowed.)

## 2. Inputs & validation

| Field             | Rule |
|-------------------|------|
| `origin`, `destination` | `{lat, lon, label}`; lat ∈ [-90, 90], lon ∈ [-180, 180]; points must be ≥ 1 mile apart and ≤ 1,500 km (932 mi) apart in a straight line |
| `departure_local` | naive ISO `YYYY-MM-DDTHH:MM`, interpreted as **wall-clock time at the origin** (origin IANA zone via timezonefinder). Converted to UTC. Must be ≥ now − 1 h and ≤ now + 7 days. DST-ambiguous times resolve to the first occurrence; non-existent times (spring-forward gap) are a validation error. |
| `load_weight_lb`  | integer, 1 ≤ x ≤ 80,000 (cargo weight, not gross) |
| `interval_miles`  | one of `10`, `25`, `50` |
| `apply_hos`       | boolean, default `true` |

The public Valhalla server rejects trips whose endpoints are more than 1,500 km apart in a
straight line (`error_code` 154). The same limit is checked up front (great-circle distance, same
Earth radius as §3.1): a longer trip fails with 400 `validation_error` on `destination`, e.g.
"Origin and destination are 1,240 mi apart. Trips can be at most 932 mi apart in a straight
line.", before any upstream call. If Valhalla still returns 154 (limit changed upstream), it maps to
the same error. `GET /api/health` reports the limit as `limits.max_trip_miles`.

Place search returns **US places only**: the hours-of-service rules, US units and routing data
are US-specific. The server always asks Photon for its maximum, 50 results: a short prefix such as
"Salt" fills a smaller page with creeks and foreign places, and Salt Lake City is only in the
larger one. It keeps features with `countrycode == "US"`, drops later duplicates of the same
label, puts cities, towns and villages (`osm_key` `place`, `osm_value` `city`, `town` or `village`)
before every other match with each group in Photon's order, then cuts to `limit`.

Gross vehicle weight sent to Valhalla = `TRUCK_TARE_LB` (env, default 35,000 lb) + load,
converted to metric tons (÷ 2204.62, rounded to 2 dp) as `costing_options.truck.weight`.

## 3. Routing

- One Valhalla `/route` request: `costing: "truck"`, `alternates: 2`, `units: "miles"`,
  `directions_type: "instructions"`, `language: "en-US"`.
- Use whatever Valhalla returns (primary + alternates), in Valhalla order, labelled
  `A`, `B`, `C`. If Valhalla returns fewer than 3 routes, return those and set
  `meta.routes_returned` accordingly; the UI says "Only N distinct truck routes found". **Do
  not fabricate alternatives.**
- Decode `legs[].shape` (polyline, precision 6). Concatenate legs.
- **Route name:** the two longest-by-length distinct `street_names[0]` values across
  maneuvers, normalised (`"I 70"` → `"I-70"`, `"US 287"` → `"US-287"`, strip trailing
  direction words North/South/East/West), formatted `via I-70 & I-35`. If no names, `via local
  roads`.
- Route flags from `summary`: `has_toll`, `has_highway`, `has_ferry`.
- Route `distance_miles` and `drive_time_s` come from Valhalla `summary.length` / `summary.time`.

### 3.1 Distance & drive-time along the geometry

- Cumulative distance per shape vertex: haversine (Earth radius 3958.7613 mi), then scaled so
  the final value equals `summary.length` (keeps mile markers consistent with the route total).
- Cumulative drive time per vertex: for each maneuver, distribute `maneuver.time` across the
  shape vertices `[begin_shape_index, end_shape_index]` **in proportion to distance** within
  that maneuver. This yields a monotonically non-decreasing `drive_s(mile)` function; evaluate
  it by linear interpolation.

## 4. Checkpoints (sampling every 10 / 25 / 50 miles)

- Checkpoints at miles `0, N, 2N, …, kN` (all `< total`) **plus** the destination at `total`.
- Position = linear interpolation along the geometry at that mile.
- **Attribution window:** checkpoint *i* owns the stretch from the midpoint with the previous
  checkpoint to the midpoint with the next one (first owns `[0, mid]`, last owns
  `[mid, total]`). Window lengths sum exactly to the route distance. Risk miles are summed
  over these windows.

## 5. ETA model

`eta(mile) = departure_utc + clock(drive_s(mile))`

### 5.1 Hours of Service (when `apply_hos` is true)

Simplified FMCSA property-carrying rules for a driver starting fresh at departure:

- **30-minute break** after every 8 cumulative hours of driving since the last break or rest.
- **10-hour rest** after 11 cumulative hours of driving since the last 10-hour rest; a rest also
  resets the 8-hour break counter.
- A break/rest is only inserted if driving remains after the threshold (no rest at arrival).
- Breaks are taken exactly where the threshold is reached (location reported as mile + lat/lon).
- `clock(d) = d + Σ duration(b)` for every break whose trigger drive-time is **strictly less**
  than `d`.
- Not modelled (documented limitation): the 14-hour window (never binding for pure driving
  from a fresh start), the 70-hour/8-day limit, fuel stops, and parking availability.

When `apply_hos` is false, `clock(d) = d`.

Trip time = arrival − departure (includes breaks). Arrival = `eta(total)`.

**Rounding of times:** every serialised duration and timestamp is rounded to whole seconds with
one rule (half up), so `trip_time_s` always equals `arrival_utc − departure_utc` in the payload.

### 5.2 Truck position track

For the map slider: positions every 600 s of **clock** time from departure through arrival
(last sample is exactly the destination at arrival). During breaks the position is constant.

## 6. Weather sampling

Open-Meteo request parameters: `hourly=wind_speed_10m,wind_gusts_10m,rain,showers,snowfall,
temperature_2m,weather_code`, `wind_speed_unit=mph`, `precipitation_unit=inch`,
`temperature_unit=fahrenheit`, `timezone=GMT`, `start_hour`/`end_hour` (UTC, `YYYY-MM-DDTHH:MM`),
multiple comma-separated coordinates per request (≤ 100 locations per request, ≤ 4 requests in
flight). Always read `hourly_units` and **assert** the expected units (`mp/h`, `inch`, `°F`);
raise a provider error if they differ — never guess conversions.

Coordinates are rounded to 0.05° before requesting (dedupes nearby points across routes and
improves cache hits; finer than the forecast models' effective resolution).

**Per-plan location budget.** After routing and before any weather call, the server counts the
unique rounded locations across all routes. Above `PLAN_MAX_WEATHER_LOCATIONS` (env, default 300)
the plan fails with 400 `validation_error` on `interval_miles`, e.g. "This trip needs 412 weather
points at 10-mile checkpoints. The free forecast service allows 300 per plan, so choose 25 or 50
miles." Only larger spacings whose count fits are suggested (counted the same way); if none fits
the sentence ends after the limit.

### 6.1 Which forecast hour applies at an ETA `t`

Open-Meteo hourly semantics: `wind_*`, `temperature_2m`, `weather_code` are **instantaneous**
at the timestamp; `rain`, `showers`, `snowfall` are **sums over the preceding hour**.

- `h0 = floor_hour(t)`, `h1 = h0 + 1 h`, `f = (t − h0) / 1 h`.
- Wind speed, gusts, temperature: linear interpolation between `h0` and `h1` values.
- Precipitation rates for the hour containing `t`, i.e. the sample stamped `h1`:
  - `rain_in_hr = rain[h1] + showers[h1]`
  - `snow_in_hr = snowfall[h1]` (inches of snow, not water equivalent)
- `weather_code`: value at the nearer of `h0`/`h1`; mapped to a short description (WMO table).

The fetch window per location must therefore cover
`[floor_hour(eta_min), floor_hour(eta_max) + 1 h]`.

## 7. Risk classification

Levels and numeric index: `low`=0, `moderate`=1, `high`=2, `severe`=3, `no_travel`=4.

### 7.1 Thresholds (lower bound inclusive except where the PDF says otherwise)

| Condition | Low | Moderate | High | Severe | No Travel |
|-----------|-----|----------|------|--------|-----------|
| Wind (sustained 10 m, mph) | `< 25` | `25 ≤ w < 35` | `35 ≤ w < 45` | `45 ≤ w < 55` | `w ≥ 55` |
| Rain (in/hr) | `< 0.10` | `0.10 ≤ r < 0.25` | `0.25 ≤ r < 0.50` | `0.50 ≤ r ≤ 1.00` | `r > 1.00` |
| Snow (in/hr) | `< 0.5` | `0.5 ≤ s < 1.0` | `1.0 ≤ s < 2.0` | `2.0 ≤ s ≤ 3.0` | `s > 3.0` |

Rationale: the PDF writes the top bands as "0.50–1.00 / >1.00" and "2.0–3.0 / >3.0", so the
Severe upper bound is inclusive for rain and snow; all other boundaries belong to the higher band.
Wind uses the **sustained** 10 m wind speed (the table says "Wind", not "Gusts"); gusts are
shown to the user for context but do not drive classification.

### 7.2 Load rules (applied to wind only, after 7.1)

- `w ≥ 55` → No Travel for any load (already covered by the table).
- `45 ≤ w < 55` **and** `load > 30,000 lb` → No Travel.
- `35 ≤ w < 45` **and** `load > 40,000 lb` → Severe.

Load thresholds are strict (`>`): exactly 30,000 / 40,000 lb does not trigger.

The effective thresholds for a given load are served by `GET /api/rules` (docs/API.md).

### 7.3 Checkpoint level

`level = max(wind_level_after_load_rules, rain_level, snow_level)`. `factors` lists all three
conditions with value, level and whether a load rule fired; `drivers` = conditions at the max level
(when level > low). A one-line plain-language `summary` of the cause (the level is shown separately
and is not repeated), e.g. `"Sustained wind 38 mph with 42,000 lb cargo, above the 40,000 lb limit
for 35 to under 45 mph"` or `"Snowfall 1.4 in/hr"`; Low: `"No significant weather"`. User-facing
text uses the level names exactly as Low, Moderate, High, Severe, No Travel, with no dashes or
middle dots.

### 7.4 Continuous risk score (heatmap & tie-free visuals)

Per condition, map the value piecewise-linearly within its band:
band `[lo, hi)` of level `L` maps to `[L, L+1)`. Low starts at 0 (value 0 → 0.0). The open
No Travel band maps to exactly `4.0`. Use band edges: wind `0, 25, 35, 45, 55`; rain
`0, 0.10, 0.25, 0.50, 1.00`; snow `0, 0.5, 1.0, 2.0, 3.0`.
If a load rule raises wind to level `R`, wind score = `max(score, R)` (i.e. `R` itself for No
Travel = 4.0). Overall score = max over conditions, clamped to `[0, 4]`.

**Invariant (must be unit-tested):** `min(floor(score), 4) == level_index` for every input.
Careful with the inclusive Severe upper bound for rain/snow: `r = 1.00` → level 3, score must
be in `[3, 4)` (use `3.999` cap for the inclusive endpoint).

## 8. Route risk summary

Over checkpoint windows:
- `miles_by_level` for all five levels (sum = distance).
- `average_risk` = Σ(level_index × window_miles) / distance (0–4).
- `max_level`, `has_no_travel`.

## 9. Recommendation

Rank routes by the tuple (ascending), with rounding to avoid float noise deciding outcomes:

1. `no_travel_miles` (rounded 0.1) — the PDF does not list No Travel; any No Travel mileage is
   strictly worse than Severe, so it ranks first.
2. `severe_miles` (rounded 0.1)
3. `high_miles` (rounded 0.1)
4. `average_risk` (rounded 0.001)
5. `trip_time_s` (includes HOS breaks; rounded to whole seconds, matching the serialised
   `trip_time_s`, so the reason for a decision is always visible in the data)
6. Valhalla order (stable final tie-break)

Output: recommended route id, a one-sentence headline, and for each other route the **first
criterion that separated it** from the winner with both values, e.g.
`"Route A: 25.0 Severe miles vs 0.0 on Route B"`. If all criteria tie except time:
`"Same weather exposure; Route B is 42 min faster"`.

**Time differences** in these sentences are the difference of the two trip times each rounded to
the nearest minute, so subtracting the durations a client shows always gives the same number.
When the two round to the same minute the sentence says "under 1 min faster" rather than a
difference the shown durations do not have.

**Headline.** It never claims a lead the comparison does not show: it names the criterion that
separated the winner from the rank 2 route (that comparison's `decided_by`).

- Winner with No Travel miles, decided by No Travel miles: "Route C (via …) has the least No
  Travel exposure (75.0 mi) but still crosses No Travel conditions."
- Winner with No Travel miles, decided by a later criterion: "Route A (via …) ties Route C on No
  Travel (100.0 mi) and has less Severe exposure (250.0 mi); it still crosses No Travel
  conditions." The second clause names the deciding criterion: "less Severe exposure (x mi)",
  "less High exposure (x mi)", "a lower average risk (0.412)" or "a shorter trip (8 h 51 m)".
- Winner with Severe but no No Travel miles: the same two forms for Severe ("has the least Severe
  exposure (x mi) but still crosses Severe weather."; "ties Route C on Severe (x mi) and has less
  High exposure (y mi); it still crosses Severe weather.").
- The remaining cases of the same rule: a tie decided only by the routing provider's order reads
  "ties Route C on No Travel (x mi) and was listed first by the routing provider; it still
  crosses No Travel conditions."; a Severe winner whose runner-up has No Travel miles reads
  "avoids No Travel conditions but still crosses Severe weather (x mi)." (it cannot claim the
  least Severe exposure then).
- Otherwise the existing sentences: only route, same weather on all routes, or the least weather
  exposure with what it avoids.

**Advisory** on the plan:
- `no_travel` — the recommended route still has No Travel miles ("Every route crosses No Travel
  conditions at this departure time. The forecast timeline shows when conditions ease; plan
  again with a later departure.")
- `severe` — recommended route has Severe miles ("Every route crosses Severe weather at this
  departure time. The forecast timeline shows when conditions ease; consider a later
  departure.")
- `null` otherwise.

## 10. Corridor weather heatmap (0–48 h)

- **Time base:** frame 0 = `floor_hour(departure_utc)`; frames every hour through +48 h
  (49 frames). Frame at `T` shows instantaneous wind at `T` and precipitation in `[T, T+1h)`
  (sample stamped `T+1h`) — identical semantics to §6.1.
- **Grid:** square cells in Web Mercator (EPSG:3857) — uniform in projected x/y, so an image overlay
  with 4 corner coordinates aligns exactly. Extent = bbox of the request's lines, derived
  server-side (client bounds are not accepted), padded by 0.5°. Cell size chosen adaptively: start
  at 20 km and grow ×1.25 until the number of **corridor cells** (cell centre within 50 miles of any
  route, measured as the exact distance to the route's line segments, not to sample points) is ≤
  `HEATMAP_MAX_CELLS` (env, default 280). Grid ≤ 120 × 120 overall.
- **Request limits** (bound the work per request): ≤ 3 lines, ≤ 300 vertices each, every vertex
  lat within ±85° and lon within ±180°, total line length ≤ 9,000 miles, derived span ≤ 60° lon
  × 40° lat.
- Only corridor cells are fetched and returned; others are transparent (mask).
- Per cell per frame return: risk score (§7.4, with the plan's load weight), wind mph,
  rain in/hr, snow in/hr — quantised ints (see API.md).
- Rendering (frontend): every frame of every layer is uploaded once per response at grid
  resolution (row 0 = north, transparent outside the corridor) and drawn on the GPU as one quad,
  smoothed with a cubic B-spline normalised by the corridor mask — no visible blocky cells, soft
  corridor edges. Scrubbing/playing the slider never triggers a network request or re-creates
  map sources.

## 11. Caching & rate limits

Django cache framework (LocMem by default; backend configurable via env). Production runs one
gunicorn worker with 8 threads because LocMem and the per-IP throttles are per process, and one
process keeps them shared so the budget below holds (the work is I/O-bound upstream calls).

- Geocode results: 24 h, key = normalised query.
- Valhalla responses: 1 h, key = rounded (5 dp) coordinates + gross weight.
- Open-Meteo: 30 min, key = rounded coordinate + UTC hour window.
- DRF throttling (anon, per IP): plan 60/h, heatmap 60/h, geocode 600/h.
- **Open-Meteo free tier:** 600 calls/min, 5,000/h, 10,000/day per IP, and every location in a
  multi-location request is one call. A plan is capped at 300 locations
  (`PLAN_MAX_WEATHER_LOCATIONS`) and its heatmap at 280 cells (`HEATMAP_MAX_CELLS`), so 300 + 280 <
  600 per minute. Worst case that is 580 calls per plan, so about 17 worst-case plans per day
  (10,000 / 580); typical trips and the per-location cache (above) allow more. Dallas to Denver at
  25 mi needs 95 plan locations plus under 280 cells.
- **Upstream 429 is our 429.** An HTTP 429 from any upstream becomes 429 `rate_limited` with a
  plain message naming the service ("The free weather service's request limit was reached. Try
  again in a minute.") and `details.retry_after_s` from the upstream `Retry-After` header (whole
  seconds) when present, else 60. No retry.

## 12. Non-goals

Turn-by-turn navigation, accounts/auth, persisting trips server-side, fuel optimisation,
bridge-height/hazmat restrictions beyond Valhalla's defaults.

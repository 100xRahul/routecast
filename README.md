# RouteCast

RouteCast plans three truck routes between two US places, forecasts the weather at each
checkpoint at the time the truck will actually be there, classifies the risk for the load being
hauled, and recommends the route with the least weather exposure. A corridor heatmap shows how
conditions around the routes change over the next 48 hours. It uses forecast data only: no road
surface, closures or traffic.

**Live app:** https://13-200-235-82.sslip.io · **Walkthrough video:** https://www.loom.com/share/2b35dda8be0c45c9b64f67e84ce0b7d1

![Desktop: a storm between Salt Lake City and Denver, three routes over the corridor risk heatmap](docs/screenshots/desktop-storm.png)

<p>
  <img src="docs/screenshots/desktop-live.png" alt="Desktop: Dallas to Denver with live weather, three Low routes and hours-of-service stops" height="400">
  <img src="docs/screenshots/phone-storm-dark.png" alt="Phone, dark theme: the storm trip with the map strip, timeline dock and answer sheet" height="400">
</p>

The storm screenshots use a synthetic forecast run through the real routing and risk rules, so
every risk level appears; the Dallas trip uses live Open-Meteo data.

## How it works

- **Routing.** Valhalla returns up to three truck routes for the origin, destination and gross
  weight.
- **Weather at ETA.** Each route is sampled every 10, 25 or 50 miles. The ETA of every checkpoint
  includes simplified hours-of-service breaks, and Open-Meteo is read for the forecast hour of
  that ETA.
- **Risk rules.** Sustained wind, rain rate and snowfall rate map to Low, Moderate, High, Severe
  or No Travel (see the spec). Cargo weight lowers the wind thresholds.
- **Recommendation.** Routes are ranked by No Travel miles, then Severe miles, then High miles,
  then average risk, then trip time. The headline names the criterion that put the winner ahead of
  the runner-up.
- **Heatmap.** A grid around the routes is forecast for 0 to 48 hours and rendered as frames you
  can scrub without further requests; the GPU draws every frame from data uploaded once.

The thresholds and formulas are in [docs/SPEC.md](docs/SPEC.md).

## Architecture

```mermaid
flowchart LR
  Browser --> Caddy
  Caddy --> Django["Django + gunicorn + WhiteNoise"]
  Django -->|/api| Domain["planner: domain rules"]
  Django -->|everything else| SPA["React app (built)"]
  Domain --> Valhalla
  Domain --> OpenMeteo["Open-Meteo"]
  Domain --> Photon
  Browser --> Tiles["OpenFreeMap tiles"]
```

Django serves the API under `/api/` and the built React app for every other path. All risk
logic lives in the backend; the frontend renders what the API returns.

## Run locally

```bash
cd backend
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
DJANGO_DEBUG=true .venv/bin/python manage.py runserver 8000
```

```bash
cd frontend
npm ci
npm run dev   # http://localhost:5173, proxies /api to localhost:8000
```

`make dev` prints these commands.

## Checks

```bash
make check
```

This runs ruff (format and lint), mypy and pytest in `backend/`, and prettier, eslint, knip,
the type-checked build and vitest in `frontend/`. CI runs the same checks plus a Docker build.

## Deploy with Docker Compose

```bash
cp backend/.env.example backend/.env
# set DJANGO_SECRET_KEY, DJANGO_ALLOWED_HOSTS and NUM_PROXIES=1 in backend/.env
SITE_ADDRESS=:80 make up                       # plain HTTP
SITE_ADDRESS=example.com make up               # HTTPS, certificate from Let's Encrypt
```

`compose.yaml` runs the `app` container (gunicorn, one worker with 8 threads) behind `caddy`,
which terminates TLS. Only Caddy publishes ports (80 and 443). Hostnames such as
`203-0-113-10.sslip.io` work for a bare IP. `make logs` follows the logs and `make down` stops
everything.

The app runs a single worker on purpose: the cache and the per-IP throttles are in-process, and
one process keeps them shared so the weather budget in SPEC section 11 holds.

## Configuration

Set in `backend/.env` (see `backend/.env.example`), except `SITE_ADDRESS`, which is read by
compose from the shell or a root `.env`.

| Variable | Purpose | Default |
| --- | --- | --- |
| `DJANGO_SECRET_KEY` | Required unless `DJANGO_DEBUG=true` | none |
| `DJANGO_DEBUG` | Development mode | `false` |
| `DJANGO_ALLOWED_HOSTS` | Comma-separated host names and IPs | `localhost,127.0.0.1` |
| `DJANGO_SSL_REDIRECT`, `DJANGO_HSTS_SECONDS` | HTTPS redirect and HSTS when Django terminates TLS | `false`, `0` |
| `NUM_PROXIES` | Trusted proxies in front, for per-IP throttling | `0` (`1` with Caddy) |
| `FRONTEND_DIST_DIR` | Built frontend directory | `../frontend/dist` |
| `VALHALLA_URL`, `OPEN_METEO_URL`, `OPEN_METEO_API_KEY`, `PHOTON_URL` | Upstreams, one per concern | public instances |
| `USER_AGENT` | Sent to upstreams | `RouteCast/1.0` |
| `TRUCK_TARE_LB` | Empty truck weight | `35000` |
| `HEATMAP_MAX_CELLS`, `PLAN_MAX_WEATHER_LOCATIONS` | Weather call budget per plan | `280`, `300` |
| `CACHE_BACKEND`, `CACHE_LOCATION`, `CACHE_MAX_ENTRIES` | Django cache | LocMem, 5000 entries |
| `SITE_ADDRESS` | Caddy site address | `:80` |

## Known limits

- Trips are capped at 932 miles straight-line, the limit of the public Valhalla server.
- US only.
- The free Open-Meteo tier allows 600 calls per minute and 10,000 per day per IP; plans and
  heatmaps are capped to stay inside it, which is about 17 worst-case plans per day.
- Hours of service are simplified: a 30-minute break after 8 hours of driving and a 10-hour rest
  after 11, for a driver starting fresh.
- Forecast weather only; the app does not know about closures, road surface or traffic.

## Documentation

- [docs/SPEC.md](docs/SPEC.md): domain rules
- [docs/API.md](docs/API.md): HTTP contract
- [docs/UX.md](docs/UX.md) and [docs/DESIGN.md](docs/DESIGN.md): interface research and design

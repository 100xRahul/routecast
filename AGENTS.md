# AGENTS.md — RouteCast (weather-aware truck routing)

Instructions for every AI agent and human working in this repo. Read this file, then
`docs/SPEC.md` (domain rules) and `docs/API.md` (HTTP contract) before writing code.

## What we are building

A React + Django web app that helps a truck driver pick the safest route given weather, load
weight and travel time. This is a **hiring assessment that will be judged as a real product**:

| Weight | Area |
|--------|------|
| 40% | Routes, weather, risk & recommendation logic — correctness |
| 40% | UI, map & heatmap smoothness and performance |
| 15% | Code quality |
| 5%  | Documentation & walkthrough |

"Prioritize correctness and clarity over extra features." Build it like production software:
typed, tested, observable, fast, and pleasant to use. Not a demo.

## Hard rules

1. **Docs are the source of truth.** `docs/SPEC.md` defines behaviour; `docs/API.md` defines
   the wire contract. Do not invent fields or change semantics. If something in a doc is wrong
   or missing, ask the coordinator (Orca `ask`) before diverging, and update the doc in the
   same change once agreed.
2. **No fallbacks.** One provider per concern (Valhalla, Open-Meteo, Photon, timezonefinder,
   OpenFreeMap). No secondary providers, no fabricated/synthesized routes, no mock or sample
   data in runtime code paths, no "if the API fails, show X instead". Upstream failure →
   typed error → clear message in the UI. Fixtures are allowed **only inside test suites**.
3. **Stay in your lane.** Edit only the paths your task assigns you. Shared files (root
   README, AGENTS.md, docs/) change only when your task says so.
4. **No secrets in git.** Config via environment variables; commit `.env.example`, never `.env`.
   Never commit `fs-assessment-spotter.pdf`.
5. **Be a polite API client.** Descriptive User-Agent, timeouts, caching, batching (see SPEC §1,
   §11). Never hammer the public Valhalla/Photon/Open-Meteo servers in loops or tests — unit tests
   must use recorded fixtures/mocks; live calls only in explicitly marked smoke tests.
6. **Verify before claiming done.** Run the linters and test suites, and exercise the real
   feature (curl the endpoint / load the page). Report evidence, not intentions.

## Repository layout

```
backend/            Django project (Python 3.14)
  config/           settings, urls, wsgi/asgi
  planner/          the Django app
    domain/         pure functions: geo, sampling, eta/hos, risk, recommend, heatmap grid, wmo codes
    providers/      valhalla.py, open_meteo.py, photon.py, http client, typed errors
    services/       plan + heatmap orchestration (providers → domain → response dicts)
    api/            DRF serializers, views, urls, exception handler, throttles
    tests/          pytest (unit tests for domain; API tests with mocked HTTP; fixtures/)
frontend/           Vite + React 19 + TypeScript (strict)
  src/api/          types.ts (mirrors docs/API.md), client, TanStack Query hooks
  src/features/     trip-form, routes, map, heatmap, timeline, ...
  src/lib/          formatting, risk palette, time zones, pure helpers
docs/               SPEC.md, API.md (+ architecture notes)
```

Domain logic lives in `backend/planner/domain/` as **pure, framework-free, fully unit-tested
functions**. Views stay thin: validate → call service → serialise. The frontend never
re-implements risk rules; it renders what the API returns.

## Commands

Backend (from `backend/`):

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
.venv/bin/python manage.py runserver 8000
.venv/bin/pytest                      # all tests (no network)
.venv/bin/ruff check . && .venv/bin/ruff format --check .
```

Frontend (from `frontend/`):

```bash
npm ci            # or npm install on first setup
npm run dev       # Vite on :5173, proxies /api → http://localhost:8000 (override with VITE_API_PROXY)
npm run build     # tsc -b && vite build
npm run lint && npm run test
```

## Code standards

**Python:** type hints everywhere (`from __future__ import annotations`), dataclasses for
domain types, no business logic in views, explicit units in names (`wind_mph`, `drive_s`,
`distance_miles`), `ruff` clean (format + lint), docstrings on public domain functions citing
the SPEC section they implement. Timezone-aware `datetime` only (UTC internally).

**TypeScript/React:** `strict` on, no `any`, no unused exports. Small components; data via
TanStack Query; map work isolated in `features/map` with imperative MapLibre sources/layers
updated via `setData` (never re-create sources per render). Format times with `Intl` and the
IANA zone from the API. Accessible: labels on inputs, keyboard-operable slider, risk always
shown as **text + colour** (never colour alone).

**Risk palette (shared everywhere):**
`low #2E9E5B` · `moderate #E8B10E` · `high #F07C1D` · `severe #D62F2F` · `no_travel #5B1A7A`.
Route identity colours must not collide with these (use blues/greys for unselected routes).

## Git

- Work on your own branch/worktree; small, focused commits with Conventional Commit messages
  (`feat(backend): …`, `fix(frontend): …`, `test: …`, `docs: …`).
- Do not rewrite history on shared branches. Do not push unless your task says so.

## Definition of done (per task)

- Feature works end-to-end against the real providers (backend) / real backend (frontend).
- Lint, type-check and tests pass; new logic has tests (boundaries for every rule).
- No TODOs or dead code left behind; no console errors in the browser.
- Your final report lists: what changed, commands run with results, known limitations.

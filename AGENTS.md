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
.venv/bin/ruff format --check . && .venv/bin/ruff check . && .venv/bin/mypy .
```

Frontend (from `frontend/`):

```bash
npm ci            # or npm install on first setup
npm run dev       # Vite on :5173, proxies /api → http://localhost:8000 (override with VITE_API_PROXY)
npm run build     # tsc -b && vite build
npm run lint      # prettier --check + eslint --max-warnings 0 + knip
npm run test
```

## Code standards

**Python:** type hints everywhere, dataclasses for domain types, no business logic in views,
explicit units in names (`wind_mph`, `drive_s`, `distance_miles`), thresholds and other rule
numbers as named constants in one module. Timezone-aware `datetime` only (UTC internally).
Use `logging`, never `print`.

**TypeScript/React:** small components; data via TanStack Query; map work isolated in
`features/map` with imperative MapLibre sources/layers updated via `setData` (never re-create
sources per render). Format times with `Intl` and the IANA zone from the API. Accessible:
labels on inputs, keyboard-operable slider, risk always shown as **text + colour**.

## Lint, format & type-check gates (must pass with zero warnings)

**Backend** — `ruff format`, `ruff check`, `mypy`:
- ruff `line-length = 100`, `target-version = "py314"`, select:
  `E W F I N UP B A C4 C90 DTZ T10 T20 ISC PIE PT RET SIM TID ARG PTH ERA PL TRY BLE FBT PERF
  RUF S DJ LOG G FIX`. `mccabe.max-complexity = 10`, `pylint.max-args = 6`.
  Tests may ignore `S101 PLR2004`. No other blanket ignores; a per-line `# noqa: CODE` needs a
  real reason.
- mypy `strict = true` with `django-stubs` and `djangorestframework-stubs`.

**Frontend** — `prettier --check`, `eslint --max-warnings 0`, `tsc -b`, `knip`:
- tsconfig: `strict`, `noUncheckedIndexedAccess`, `noImplicitOverride`,
  `noFallthroughCasesInSwitch`, `noUnusedLocals`, `noUnusedParameters`, `verbatimModuleSyntax`.
- ESLint flat config: `@eslint/js` recommended, `typescript-eslint` `strictTypeChecked` +
  `stylisticTypeChecked`, `eslint-plugin-react-hooks` recommended, `eslint-plugin-react-refresh`,
  `eslint-plugin-jsx-a11y` recommended, `eslint-plugin-simple-import-sort`,
  `@eslint-community/eslint-plugin-eslint-comments` (disables require a description),
  `eslint-config-prettier` last; `linterOptions.reportUnusedDisableDirectives: "error"`.
  Rules on top: `no-console`, `eqeqeq`, `curly`, `no-nested-ternary`, `no-warning-comments`,
  `complexity: 12`, `max-lines: 300` (skip blank/comments),
  `@typescript-eslint/consistent-type-imports`, `@typescript-eslint/switch-exhaustiveness-check`.
- `knip` reports no unused files, exports or dependencies.

## No AI slop

Code should read as if written by a senior engineer who is short on time.

- **Comments are rare.** Write none by default. Add one only for a non-obvious *why* (a provider
  quirk, a unit gotcha). Never restate the code, narrate steps, add section banners, change-log
  notes ("added X", "now handles Y"), TODO/FIXME, or commented-out code. No docstrings that
  repeat the signature; a one-line `"""SPEC §7.2."""` reference on a rule-implementing domain
  function is the most a docstring should say.
- **No speculative abstraction.** No base classes, factories, registries or interfaces with one
  implementation; no `utils`/`helpers` grab-bags; no config knobs for things that never vary.
- **No defensive noise.** No `try/except` that only logs and re-raises or swallows; no checks for
  states the types already rule out; no optional chaining or `?? default` on values that are
  never null; no catch-all `except Exception` outside the API error boundary.
- **No silent defaults** that hide failures (see Hard rule 2).
- **Names carry meaning**: no `data`, `result`, `temp`, `item2`, `handleClick2`, `processData`.
- **No emoji** in code, logs, UI copy or commits. UI copy is short and factual, not marketing.
- **No duplicate logic** across layers; the frontend never re-derives risk.
- Delete dead code instead of leaving it; don't keep "just in case" exports or parameters.

## Tests: essential only

Write few tests, and only where they protect graded correctness. Prefer compact
table-driven (`pytest.mark.parametrize` / `it.each`) tests over many near-identical functions.

**Do test:** risk thresholds and load rules at their boundaries, the score/level invariant
(one property test), checkpoint windows, ETA/HOS, forecast-hour selection, recommendation
ranking, heatmap grid math, provider payload parsing (one recorded fixture each), one API happy
path plus the error envelope; on the frontend, non-trivial pure helpers only (route
segmentation by mile, track interpolation, heatmap frame painting, URL state codec).

**Don't test:** framework behaviour, trivial getters/formatters, that a component renders,
snapshots, that a mock was called, or the same branch twice. No tests written just to raise
a count — a test that can't fail for a real bug should not exist.

**Risk palette (shared everywhere):**
`low #2E9E5B` · `moderate #E8B10E` · `high #F07C1D` · `severe #D62F2F` · `no_travel #5B1A7A`.
Route identity colours must not collide with these (use blues/greys for unselected routes).

## Git

- Work on your own branch/worktree; small, focused commits with Conventional Commit messages
  (`feat(backend): …`, `fix(frontend): …`, `test: …`, `docs: …`).
- Do not rewrite history on shared branches. Do not push unless your task says so.

## Definition of done (per task)

- Feature works end-to-end against the real providers (backend) / real backend (frontend).
- All lint/format/type gates above pass with zero warnings; essential tests pass.
- No TODOs, dead code or slop (see "No AI slop"); no console errors in the browser.
- Your final report lists: what changed, commands run with results, known limitations.

# RouteCast

Weather-aware truck routing. Given origin, destination, departure time and load weight, the app
plans three truck routes, forecasts weather at each checkpoint's ETA, classifies risk and
recommends the safest route. Django API in `backend/`, React app in `frontend/`.

## Read before changing behaviour

- `docs/SPEC.md`: domain rules (risk thresholds, load rules, ETA and HOS, recommendation,
  heatmap). It is the source of truth; if it is wrong, fix it in the same change.
- `docs/API.md`: the HTTP contract shared by both apps. Change it first, then both sides.
- `backend/AGENTS.md` and `frontend/AGENTS.md`: commands and conventions for each app.

## Layout

```
backend/    Django + DRF API; domain rules in planner/domain/
frontend/   Vite + React + TypeScript + MapLibre
docs/       spec and API contract
```

## Rules

- One upstream per concern: Valhalla (routing), Open-Meteo (weather), Photon (geocoding).
  No fallback providers, no synthesized routes, no sample data outside tests. When an
  upstream fails, return the error envelope from `docs/API.md`.
- Risk logic lives only in the backend. The frontend renders what the API returns.
- Configuration comes from environment variables (`backend/.env.example`). Never commit secrets.
- Comments explain a non-obvious why. Don't restate code, leave TODOs or keep commented-out code.
- Add an abstraction only when a second use exists: no single-implementation interfaces,
  factories or `utils` grab-bags.
- Tests guard behaviour that can actually break; each app's AGENTS.md lists what to cover.
  Unit tests never call the network.

## Before you finish

Run the check commands in the AGENTS.md of each app you touched and fix every failure.

## Git

Conventional Commits (`feat(backend): …`, `fix(frontend): …`, `docs: …`), small and focused.

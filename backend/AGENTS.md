# Backend

Django + Django REST Framework, Python 3.14.

## Commands

Run from `backend/`:

```bash
python3 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
.venv/bin/python manage.py runserver 8000
```

Checks (all must pass before finishing):

```bash
.venv/bin/ruff format --check . && .venv/bin/ruff check . && .venv/bin/mypy . && .venv/bin/pytest
```

## Structure

- `planner/domain/`: pure functions and dataclasses, no Django or HTTP imports. Every rule in
  `docs/SPEC.md` is implemented here.
- `planner/providers/`: one module per upstream API. Parses responses into domain types and
  raises typed errors.
- `planner/services/`: combines providers and domain into API-shaped responses.
- `planner/api/`: serializers, views, URLs, error handler, throttles. Views stay thin.

## Conventions

- Datetimes are timezone-aware UTC; local zones appear only in serialized output.
- Units are part of names: `wind_mph`, `drive_s`, `distance_miles`.
- Rule thresholds are named constants in one module, never inline numbers.
- Lint and type settings live in `pyproject.toml` (ruff, mypy strict). No blanket ignores.
- Log with `logging`; never `print`.

## Tests

Cover: risk thresholds and load rules at their boundaries (one parametrized table), the
score/level invariant (one property test), checkpoint windows, ETA and HOS, forecast-hour
selection, recommendation ranking, heatmap grid, provider parsing from recorded fixtures in
`planner/tests/fixtures/`, and one API happy path plus the error envelopes. Nothing beyond that.

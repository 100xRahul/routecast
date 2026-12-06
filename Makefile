.PHONY: dev check build up down logs

dev:
	@echo "backend:  cd backend && DJANGO_DEBUG=true .venv/bin/python manage.py runserver 8000"
	@echo "frontend: cd frontend && npm run dev"

check:
	cd backend && .venv/bin/ruff format --check . && .venv/bin/ruff check . && .venv/bin/mypy . && .venv/bin/pytest && DJANGO_DEBUG=true .venv/bin/python manage.py check --fail-level WARNING
	cd frontend && npm run lint && npm run build && npm run test

build:
	docker compose build

up:
	docker compose up -d

down:
	docker compose down

logs:
	docker compose logs -f

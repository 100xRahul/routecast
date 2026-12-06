FROM node:22.23.5-slim AS frontend
WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM python:3.14.10-slim
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
RUN useradd --system --uid 10001 --no-create-home routecast
WORKDIR /app
COPY backend/requirements.txt backend/
RUN pip install -r backend/requirements.txt
COPY backend/ backend/
COPY --from=frontend /frontend/dist frontend/dist
# Precompressed .gz siblings let WhiteNoise serve assets without compressing per request.
RUN python -m whitenoise.compress frontend/dist
USER routecast
WORKDIR /app/backend
EXPOSE 8000
# One process: the Django cache and per-IP throttles are in-process (docs/SPEC.md section 11).
CMD ["gunicorn", "config.wsgi", "--bind", "0.0.0.0:8000", "--workers", "1", "--worker-class", "gthread", "--threads", "8", "--access-logfile", "-"]

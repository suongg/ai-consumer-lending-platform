FROM postgres:16-bookworm AS pgtools
FROM python:3.11-slim-bookworm
ENV PYTHONUNBUFFERED=1 PYTHONDONTWRITEBYTECODE=1 LENDING_CLOUD=1 OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 MKL_NUM_THREADS=1 MALLOC_ARENA_MAX=2
WORKDIR /srv
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 ca-certificates libpq5 liblz4-1 libzstd1 && rm -rf /var/lib/apt/lists/*
COPY --from=pgtools /usr/lib/postgresql/16/bin/pg_restore /usr/local/bin/pg_restore
RUN pg_restore --version
COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt duckdb==1.5.6 catboost==1.2.10
COPY backend/ backend/
COPY packages/ packages/
RUN mkdir -p data artifacts/models && chown -R nobody:nogroup data artifacts
USER nobody
CMD ["python","-m","backend.cloud"]

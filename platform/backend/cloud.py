"""Start the cloud API only after restoring verified private assets."""

import hashlib
import os
from pathlib import Path

import psycopg

ROOT = Path(__file__).resolve().parents[1]
ASSETS = (
    "data/applications.duckdb",
    "data/history.duckdb",
    "artifacts/models/term.cbm",
    "artifacts/models/term.npz",
    "artifacts/models/model.json",
)
ROLES = ("OFFICER", "MANAGER", "EXECUTIVE", "ADMIN")


def restore(conn, root=ROOT):
    for name in ASSETS:
        path = root / name
        path.parent.mkdir(exist_ok=True, parents=True)
        tmp = path.with_suffix(".partial")
        digest = hashlib.sha256()
        count = 0
        with tmp.open("wb") as out, conn.cursor(name="asset") as cur:
            cur.execute(
                "SELECT part,content FROM lending_asset WHERE filename=%s ORDER BY part",
                (name,),
            )
            for part, content in cur:
                if part != count:
                    raise RuntimeError("Missing asset block")
                out.write(content)
                digest.update(content)
                count += 1
        expected = conn.execute(
            "SELECT digest FROM lending_manifest WHERE filename=%s", (name,)
        ).fetchone()
        if not expected or not count or digest.hexdigest() != expected[0]:
            raise RuntimeError(f"Invalid asset: {name}")
        tmp.replace(path)


def main():
    os.environ["LENDING_CLOUD"] = "1"
    secret = Path("/etc/secrets/lending.env")
    if secret.is_file():
        from dotenv import load_dotenv

        load_dotenv(secret, interpolate=False)
    for role in ROLES:
        if len(os.environ.get(f"LENDING_{role}_SHA256", "")) != 64:
            raise RuntimeError("Configure all role keys before deployment")
    with psycopg.connect(os.environ["DATABASE_URL"], connect_timeout=15) as conn:
        if conn.execute("SELECT version_num FROM alembic_version").fetchone() != (
            "0004_workflow",
        ):
            raise RuntimeError("Database not ready")
        restore(conn)
    import uvicorn

    from packages.lending_engine.inference import bundle
    from packages.lending_engine.terms import term_model

    bundle()
    term_model()
    uvicorn.run(
        "backend.app.main:app",
        host="0.0.0.0",
        port=int(os.getenv("PORT", "8000")),
        access_log=False,
    )


if __name__ == "__main__":
    main()

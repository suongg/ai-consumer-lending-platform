"""Start the cloud API only after restoring verified private assets."""

import hashlib
import os
import subprocess
import tempfile
import zlib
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
                content = zlib.decompress(content)
                out.write(content)
                digest.update(content)
                count += 1
        expected = conn.execute(
            "SELECT digest FROM lending_manifest WHERE filename=%s", (name,)
        ).fetchone()
        if not expected or not count or digest.hexdigest() != expected[0]:
            raise RuntimeError(f"Invalid asset: {name}")
        tmp.replace(path)


def bootstrap(conn):
    if conn.execute("SELECT to_regclass('alembic_version')").fetchone()[0]:
        return
    # Only an operator-prepared, pinned backup may initialize an empty database.
    expected = os.environ.get("LENDING_BACKUP_SHA256")
    if (
        not expected
        or not conn.execute("SELECT to_regclass('lending_bootstrap')").fetchone()[0]
    ):
        raise RuntimeError("Database not initialized")
    with tempfile.NamedTemporaryFile() as dump:
        with conn.cursor(name="backup") as cur:
            cur.execute("SELECT content FROM lending_bootstrap ORDER BY part")
            for (block,) in cur:
                dump.write(block)
        dump.seek(0)
        if hashlib.file_digest(dump, "sha256").hexdigest() != expected:
            raise RuntimeError("Backup digest mismatch")
        db = psycopg.conninfo.conninfo_to_dict(os.environ["DATABASE_URL"])
        print("Restoring verified PostgreSQL snapshot", flush=True)
        subprocess.run(
            [
                "pg_restore",
                "--single-transaction",
                "--no-owner",
                "--no-acl",
                "-d",
                db["dbname"],
                dump.name,
            ],
            check=True,
            env={
                "PATH": os.environ["PATH"],
                "PGHOST": db["host"],
                "PGUSER": db["user"],
                "PGPASSWORD": db["password"],
                "PGPORT": db.get("port", "5432"),
            },
        )
    if conn.execute("SELECT count(*) FROM replay_record").fetchone()[0] != 278232:
        raise RuntimeError("Incorrect record count")
    conn.execute("DROP TABLE lending_bootstrap")
    conn.commit()
    print("Database restored", flush=True)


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
        bootstrap(conn)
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

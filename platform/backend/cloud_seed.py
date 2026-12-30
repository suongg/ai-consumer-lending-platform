"""Upload private inference assets to the restored cloud database, never Git."""

import hashlib
import os

import psycopg

from .cloud import ASSETS, ROOT


def seed(conn):
    if conn.execute("SELECT count(*) FROM replay_record").fetchone()[0] != 278232:
        raise ValueError("Restore the Home Credit database before uploading assets")
    conn.execute(
        "CREATE TABLE lending_manifest(filename text PRIMARY KEY, digest text NOT NULL)"
    )
    conn.execute(
        "CREATE TABLE lending_asset(filename text NOT NULL REFERENCES lending_manifest, part int NOT NULL, content bytea NOT NULL, PRIMARY KEY(filename,part))"
    )
    for name in ASSETS:
        with (ROOT / name).open("rb") as f:
            digest = hashlib.file_digest(f, "sha256").hexdigest()
            conn.execute("INSERT INTO lending_manifest VALUES(%s,%s)", (name, digest))
            f.seek(0)
            with conn.cursor().copy(
                "COPY lending_asset(filename,part,content) FROM STDIN (FORMAT BINARY)"
            ) as cp:
                cp.set_types(["text", "int4", "bytea"])
                for i, block in enumerate(iter(lambda: f.read(512 * 1024), b"")):
                    cp.write_row((name, i, block))
        print("Stored", name, flush=True)


if __name__ == "__main__":
    with psycopg.connect(os.environ["CLOUD_DATABASE_URL"], connect_timeout=15) as conn:
        seed(conn)

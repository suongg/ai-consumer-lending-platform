"""Build and atomically publish a local, indexed NB01 history store."""

import argparse
import json
import shutil
import tempfile
import zipfile
from pathlib import Path

import duckdb

from packages.lending_engine.features.history import SOURCES, STORE, aggregate


def member(z, name):
    matches = [n for n in z.namelist() if Path(n).name.lower() == name.lower()]
    if len(matches) != 1:
        raise ValueError(f"Expected one {name}")
    return matches[0]


def stage(db, source, folder):
    for table, columns in SOURCES.items():
        name = table + ".csv"
        if source.is_dir():
            path = source / name
        else:
            path = folder / name
            with (
                zipfile.ZipFile(source) as z,
                z.open(member(z, name)) as src,
                path.open("wb") as dest,
            ):
                shutil.copyfileobj(src, dest, 1024 * 1024)
        db.read_csv(str(path), header=True, all_varchar=True).create_view(
            "csv_" + table
        )
        selection = []
        for col in columns.split():
            typ = (
                "VARCHAR"
                if col
                in (
                    "NAME_CONTRACT_STATUS",
                    "NAME_CONTRACT_TYPE",
                    "CREDIT_ACTIVE",
                    "STATUS",
                )
                else "BIGINT"
                if col.startswith("SK_ID_")
                else "DOUBLE"
            )
            selection.append(f'CAST("{col}" AS {typ}) AS "{col}"')
        db.execute(
            f"CREATE TEMP TABLE {table} AS SELECT "
            + ",".join(selection)
            + f" FROM csv_{table}"
        )
        db.execute(f"DROP VIEW csv_{table}")
        print(
            table, db.execute(f"SELECT count(*) FROM {table}").fetchone()[0], flush=True
        )


def compare(db, keys):
    checks = [
        f"""count(*) FILTER(WHERE (a.{k} IS NULL)<>(b.{k} IS NULL)
             OR abs(a.{k}-b.{k})>1e-7+1e-6*abs(b.{k}))"""
        for k in keys
    ]
    row = db.execute(
        "SELECT count(*),"
        + ",".join(checks)
        + " FROM history a JOIN expected b USING(SK_ID_CURR)"
    ).fetchone()
    failures = {key: n for key, n in zip(keys, row[1:], strict=True) if n}
    print("Compared", row[0], "x", len(keys), "mismatches", failures, flush=True)
    if failures or row[0] != db.execute("SELECT count(*) FROM expected").fetchone()[0]:
        raise ValueError("NB01 parity failure")


def build(source, reference, store=STORE):
    with tempfile.TemporaryDirectory(dir=store.parent) as tmp:
        folder = Path(tmp)
        path = folder / store.name
        with duckdb.connect(
            str(path), config={"threads": 4, "memory_limit": "3GB"}
        ) as db:
            with zipfile.ZipFile(reference) as z:
                features = folder / "features.parquet"
                features.write_bytes(z.read(member(z, "features.parquet")))
                names = json.loads(z.read(member(z, "feature_list.json")))[
                    "prediction_features"
                ][126:]
            if len(names) != 72 or any(not k.replace("_", "").isalnum() for k in names):
                raise ValueError("Unexpected history schema")
            db.read_parquet(str(features)).create_view("expected")
            db.execute("CREATE TEMP TABLE ids AS SELECT SK_ID_CURR FROM expected")
            if source:
                stage(db, source, folder)
                aggregate(db)
                compare(db, names)
            else:
                db.execute(
                    "CREATE TABLE history AS SELECT SK_ID_CURR,"
                    + ",".join(names)
                    + " FROM expected"
                )
                db.execute("CREATE UNIQUE INDEX history_id ON history(SK_ID_CURR)")
            if db.table("history").columns[1:] != names:
                raise ValueError("Unexpected column order")
            mode = "RAW_NB01" if source else "NB01_SNAPSHOT"
            db.execute("CREATE TABLE metadata AS SELECT ? AS source", [mode])
            print(mode, db.execute("SELECT count(*) FROM history").fetchone()[0])
        path.replace(store)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument(
        "--raw", type=Path, help="Home Credit competition ZIP or CSV directory"
    )
    group.add_argument(
        "--snapshot", action="store_true", help="Index existing NB01 outputs only"
    )
    parser.add_argument(
        "--reference", type=Path, default=STORE.parents[2] / "results nb01.zip"
    )
    args = parser.parse_args()
    build(args.raw, args.reference)

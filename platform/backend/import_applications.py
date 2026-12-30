"""Build the application_train index from the original file. Never persist TARGET."""

import argparse
import json
import shutil
import tempfile
import zipfile
from pathlib import Path

import duckdb

from backend.import_history import member
from packages.lending_engine.features.history import STORE

INDEX = STORE.with_name("applications.duckdb")
ROOT = INDEX.parents[2]


def build(source, reference):
    with tempfile.TemporaryDirectory(dir=INDEX.parent) as tmp:
        folder = Path(tmp)
        path = folder / INDEX.name
        csv = folder / "application_train.csv"
        if source.suffix.lower() == ".zip":
            with (
                zipfile.ZipFile(source) as z,
                z.open(member(z, csv.name)) as src,
                csv.open("wb") as dst,
            ):
                shutil.copyfileobj(src, dst, 1024 * 1024)
        else:
            csv = source / csv.name if source.is_dir() else source
        with zipfile.ZipFile(reference) as z:
            expected = folder / "features.parquet"
            expected.write_bytes(z.read(member(z, expected.name)))
        data = json.loads(
            (INDEX.parents[1] / "artifacts/models/model.json").read_text()
        )
        cols = data["cols"][:126]
        cats = data["cats"]
        if len(cols) != 126 or any(not k.replace("_", "").isalnum() for k in cols):
            raise ValueError("Invalid model schema")
        with duckdb.connect(str(path), config={"threads": 4}) as db:
            db.read_csv(str(csv), header=True, all_varchar=True).create_view("raw")
            db.read_parquet(str(expected)).create_view("expected")
            fields = []
            for col in cols:
                if col not in db.table("raw").columns:
                    continue
                expr = f"CAST({col} AS DOUBLE)"
                if col in cats:
                    expr = f"nullif({col},'XNA')"
                    if col == "NAME_FAMILY_STATUS":
                        expr = f"nullif({expr},'Unknown')"
                if col == "DAYS_EMPLOYED":
                    expr = f"nullif({expr},365243)"
                fields.append(expr + " AS " + col)
            if len(fields) != 117:
                raise ValueError("Missing raw columns")
            db.execute(
                """CREATE TEMP TABLE cleaned AS SELECT SK_ID_CURR::INTEGER SK_ID_CURR,
                IF(DAYS_EMPLOYED='365243',1,0) FLAG_DAYS_EMPLOYED_ANOM,"""
                + ",".join(fields)
                + """
                FROM raw WHERE NAME_CONTRACT_TYPE='Cash loans'"""
            )
            db.execute("""CREATE TABLE applications AS SELECT cleaned.*,expected.SPLIT,
             -cleaned.DAYS_BIRTH/365.25 AGE_YEARS,-cleaned.DAYS_EMPLOYED/365.25 EMPLOYED_YEARS,
             cleaned.AMT_ANNUITY/cleaned.AMT_INCOME_TOTAL PTI,
             cleaned.AMT_CREDIT/cleaned.AMT_INCOME_TOTAL CREDIT_INCOME_RATIO,
             cleaned.AMT_ANNUITY/cleaned.AMT_CREDIT ANNUITY_CREDIT_RATIO,
             cleaned.AMT_CREDIT/cleaned.AMT_GOODS_PRICE CREDIT_GOODS_RATIO,
             list_count([cleaned.EXT_SOURCE_1,cleaned.EXT_SOURCE_2,cleaned.EXT_SOURCE_3]) EXT_SOURCE_COUNT,
             list_avg([cleaned.EXT_SOURCE_1,cleaned.EXT_SOURCE_2,cleaned.EXT_SOURCE_3]) EXT_MEAN
             FROM cleaned LEFT JOIN expected USING(SK_ID_CURR) ORDER BY cleaned.SK_ID_CURR""")
            db.execute("CREATE UNIQUE INDEX app_id ON applications(SK_ID_CURR)")
            if db.table("applications").count("*").fetchone()[0] != 278232:
                raise ValueError("Unexpected loan cohort")
            checks = []
            for k in cols:
                cond = (
                    f"a.{k} IS DISTINCT FROM e.{k}"
                    if k in cats
                    else f"(a.{k} IS NULL)<>(e.{k} IS NULL) OR abs(a.{k}-e.{k})>1e-7+1e-6*abs(e.{k})"
                )
                checks.append(f"count(*) FILTER(WHERE {cond})")
            row = db.execute(
                "SELECT count(*),"
                + ",".join(checks)
                + " FROM applications a JOIN expected e USING(SK_ID_CURR)"
            ).fetchone()
            bad = {k: n for k, n in zip(cols, row[1:], strict=True) if n}
            print("NB01", row[0], len(cols), "mismatches", bad)
            if row[0] != 278232 or bad:
                raise ValueError("NB01 comparison failed")
        path.replace(INDEX)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--raw", type=Path, default=ROOT / "home-credit-default-risk.zip"
    )
    parser.add_argument("--reference", type=Path, default=ROOT / "results nb01.zip")
    args = parser.parse_args()
    build(args.raw, args.reference)

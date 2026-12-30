"""Build a private, read-only browser file and an aggregate-only public summary."""

import gzip
import json
from collections import Counter
from pathlib import Path

import duckdb
from sqlalchemy import text

from backend.app.core.database import build_engine

ROOT = Path(__file__).resolve().parents[1]
ACTIONS = {"KEEP", "REDUCE_90", "REDUCE_80", "REDUCE_70", "REVIEW", "NO_LOAN"}


def export():
    with duckdb.connect(
        str(ROOT / "data/applications.duckdb"), read_only=True
    ) as source:
        customers = source.execute("""
            SELECT SK_ID_CURR,AMT_CREDIT,AMT_INCOME_TOTAL,AMT_ANNUITY,AMT_GOODS_PRICE
            FROM applications ORDER BY SK_ID_CURR
        """).fetchall()
    if not customers:
        raise ValueError("Empty application catalog")
    query = text("""
        SELECT sk_id_curr,principal::float8,pd::float8,action,proposed::float8,
               (detail->>'term')::float8,(detail->>'payment_final')::float8
        FROM replay_record ORDER BY sk_id_curr
    """)
    counts = Counter()
    private = ROOT / "data/home-credit.json.gz"
    temp = private.with_suffix(".tmp")
    prev = 0
    with (
        build_engine().connect() as db,
        gzip.open(temp, "wt", encoding="utf8", compresslevel=4) as out,
    ):
        out.write('{"schema":"home-credit-v1","rows":[')
        for profile, result in zip(
            customers, db.execution_options(yield_per=5000).execute(query), strict=True
        ):
            sk, credit, income, payment, goods = profile
            key, base, pd, action, proposed, term, final = result
            if (
                sk != key
                or sk <= prev
                or base != credit
                or action not in ACTIONS
                or not 0 <= pd <= 1
            ):
                raise ValueError(f"Catalog mismatch at {sk}")
            if prev:
                out.write(",")
            prev = sk
            counts[action] += 1
            json.dump(
                [sk, credit, income, payment, goods, pd, action, proposed, term, final],
                out,
                allow_nan=False,
                separators=(",", ":"),
            )
        out.write("]}")
    temp.replace(private)
    summary = {"total": len(customers), "counts": dict(sorted(counts.items()))}
    (ROOT / "UIUX/Interactive/summary.js").write_text(
        "const portfolioSummary = " + json.dumps(summary, indent=2) + ";\n", encoding="utf8"
    )
    print(summary, private.stat().st_size)


if __name__ == "__main__":
    export()

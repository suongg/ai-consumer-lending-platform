"""Search the local cash-loan population and preview inference without writing."""

import duckdb
from fastapi import APIRouter, Depends, HTTPException, Query

from packages.lending_engine.features.contract import BASE, DERIVED
from packages.lending_engine.features.history import STORE, lookup
from packages.lending_engine.inference import bundle, score

from .replay import allow, me

INDEX = STORE.with_name("applications.duckdb")
router = APIRouter(prefix="/api/v1/applications/catalog")
Actor = Depends(me)
Prefix = Query("", pattern="^[0-9]{0,6}$")


def connect():
    if not INDEX.is_file():
        raise HTTPException(503, "Chưa lập chỉ mục application_train.csv.")
    return duckdb.connect(str(INDEX), read_only=True)


@router.get("")
def search(q: str = Prefix, user=Actor):
    allow(user, "OFFICER", "MANAGER")
    with connect() as db:
        matches = db.execute(
            """SELECT SK_ID_CURR,SPLIT FROM applications
             WHERE SK_ID_CURR BETWEEN ? AND ? ORDER BY SK_ID_CURR LIMIT 12""",
            [int(q.ljust(6, "0")), int(q.ljust(6, "9"))],
        ).fetchall()
    return [{"id": sk, "split": split} for sk, split in matches]


def inputs(row, cols):
    return {
        **{v: row[k] for k, v in BASE.items()},
        "features": {k: row[k] for k in cols if k not in BASE and k not in DERIVED},
    }


@router.get("/{sk}")
def preview(sk: int, user=Actor):
    allow(user, "OFFICER", "MANAGER")
    with connect() as db:
        result = db.execute("SELECT * FROM applications WHERE SK_ID_CURR=?", [sk])
        record = result.fetchone()
        if record is None:
            raise HTTPException(404, "Không tìm thấy hồ sơ Cash Loans.")
        row = dict(zip([d[0] for d in result.description], record, strict=True))
    try:
        data, _, _ = bundle()
        cols = data["cols"]
        history, source = lookup(sk, cols[126:])
        row.update(history)
        payload = inputs(row, cols)
        response = {
            "reference": f"HC-{sk}",
            "split": row["SPLIT"],
            "sk": sk,
            "inputs": payload,
            "columns": {k: row[k] for k in cols},
        }
        if any(
            not payload[k] or payload[k] <= 0
            for k in ["credit", "payment", "income", "goods"]
        ):
            return {
                **response,
                "prediction": None,
                "warning": "Thiếu số tiền hợp lệ để tính khuyến nghị. Hãy kiểm tra và bổ sung.",
            }
        prediction = score(payload)
        prediction.update(
            history_source=source,
            history_groups=[
                k[4:] for k, v in history.items() if k.startswith("HAS_") and v == 1
            ],
        )
        return {**response, "prediction": prediction}
    except (ValueError, OSError, duckdb.Error, RuntimeError) as exc:
        raise HTTPException(503, "Kiểm tra chỉ mục lịch sử và mô hình dự báo.") from exc

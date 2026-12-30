"""End-to-end parity against untouched Test rows. Never reads the replay database."""

import tempfile
import zipfile
from pathlib import Path

import duckdb
import numpy as np
from scipy.special import expit, logit

from backend.app.api.catalog import INDEX, inputs
from packages.lending_engine.features.contract import matrix
from packages.lending_engine.features.history import STORE
from packages.lending_engine.inference import bundle, score


def check(tmp):
    root = Path(__file__).resolve().parents[2]
    db = duckdb.connect()
    for nb, suffix, alias in (
        ("01", "features.parquet", "f"),
        ("06", "E8_application_by_customer.csv", "e"),
    ):
        with zipfile.ZipFile(next(root.glob("results nb" + nb + "*.zip"))) as z:
            (path,) = [x for x in z.namelist() if x.endswith(suffix)]
            target = tmp / suffix
            target.write_bytes(z.read(path))
            (
                db.read_parquet(str(target)) if nb == "01" else db.read_csv(str(target))
            ).create_view(alias)
    data, model, _ = bundle()
    cols = data["cols"]
    db.execute(
        f"ATTACH '{INDEX.as_posix().replace(chr(39), chr(39) * 2)}' AS catalog (READ_ONLY)"
    )
    db.execute(
        f"ATTACH '{STORE.as_posix().replace(chr(39), chr(39) * 2)}' AS hist (READ_ONLY)"
    )
    db.execute(
        "CREATE VIEW actual AS SELECT a.*,h.* EXCLUDE(SK_ID_CURR) FROM catalog.applications a JOIN hist.history h USING(SK_ID_CURR)"
    )
    query = (
        "SELECT "
        + ",".join("a." + k for k in cols)
        + """,e.p_observed_contract,e.primary_action,e.term_estimate_periods,f.SK_ID_CURR
        FROM f JOIN actual a USING(SK_ID_CURR) JOIN e USING(SK_ID_CURR) WHERE f.SPLIT='test' AND f.ECON_VALID AND f.AMT_GOODS_PRICE>0
        ORDER BY CASE WHEN f.SK_ID_CURR=100992 THEN 0 WHEN e.primary_action LIKE 'REDUCE%' OR e.primary_action='NO_LOAN' THEN 1 ELSE 2 END,f.SK_ID_CURR LIMIT 2048"""
    )
    records = db.execute(query).fetchall()
    db.close()
    expected = []
    actions = {}
    errors = []
    for row in records:
        values = dict(zip(cols, row))
        payload = inputs(values, cols)
        expected.append(matrix(payload, data, [1.0])[0])
        if len(expected) <= 220 or len(expected) % 20 == 0:
            result = score(payload)
            if result["term"]["term_point"] != row[-2] or result["action"] != row[-3]:
                errors.append((row[-1], row[-3], result["action"], result["reason"]))
            actions[row[-3]] = actions.get(row[-3], 0) + 1
    raw = model.predict(np.array(expected), num_threads=2)
    cal = data["cal"]
    pd = expit(cal["platt_a"] + cal["platt_b"] * logit(np.clip(raw, 1e-6, 1 - 1e-6)))
    delta = abs(pd - np.array([r[-4] for r in records]))
    print(
        "API matrix",
        np.shape(expected),
        "max PD error",
        max(delta),
        "mismatches",
        sum(delta > 1e-5),
    )
    print("E8", actions, "mismatches", len(errors), errors[:10])
    if errors or len(expected) != 2048 or max(delta) > 1e-5:
        raise ValueError("Test parity failure")


if __name__ == "__main__":
    with tempfile.TemporaryDirectory() as folder:
        check(Path(folder))

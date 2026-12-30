"""Build the NB02 + NB04 package offline without unpickling executable objects."""

import csv
import hashlib
import json
import tempfile
import zipfile
import zlib
from pathlib import Path

import duckdb
import lightgbm as lgb
import numpy as np
from scipy.special import expit, logit

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "artifacts/models"


def support_stats(values):
    x = np.log(values)
    edges = np.quantile(x, np.arange(1, 10) / 10, axis=0)
    indices = [
        np.searchsorted(edges[:, j], col, side="right") for j, col in enumerate(x.T)
    ]
    size = 10 ** x.shape[1]
    hist = np.bincount(
        np.ravel_multi_index(indices, (10,) * x.shape[1]), minlength=size
    )
    return {
        "edges": edges.tolist(),
        "bounds": np.quantile(x, [0.005, 0.995], axis=0).tolist(),
        "counts": hist.tolist(),
    }


def export(folder):
    with zipfile.ZipFile(ROOT.parent / "results nb02.zip") as z:
        config = json.loads(z.read("phase1_model_config.json"))
        data = zlib.decompress(z.read("phase1_final_artifacts.joblib"))
        start = data.index(b"tree\nversion=")
        end = data.index(b"\n", data.index(b"pandas_categorical:", start))
        native = data[start : end + 1].decode()
        model = lgb.Booster(model_str=native)
        assert model.feature_name() == config["prediction_features"]
        assert model.num_trees() == 675
        for filename in ["risk_test_predictions.csv", "risk_dev_oof_predictions.csv"]:
            z.extract(filename, folder)
    with zipfile.ZipFile(ROOT.parent / "results nb01.zip") as z:
        z.extract("features.parquet", folder)
    with zipfile.ZipFile(ROOT.parent / "results nb04-final4.zip") as z:
        (name,) = [n for n in z.namelist() if n.endswith("/locked_scenario_grid.csv")]
        grid = [
            r
            for r in csv.DictReader(z.read(name).decode().splitlines())
            if r["primary"] == "True"
        ]
        assert len(grid) == 87 and all(not r["cap"] for r in grid)
    db = duckdb.connect()
    db.from_parquet(str(folder / "features.parquet")).create_view("features")
    db.read_csv(str(folder / "risk_test_predictions.csv")).create_view("pred")
    db.read_csv(str(folder / "risk_dev_oof_predictions.csv")).create_view("dev")
    cols = config["prediction_features"]
    cats = dict(
        zip(config["categorical_features"], model.pandas_categorical, strict=True)
    )
    cal = config["calibration"]
    # Validate category order, numeric transformation and calibration on held-out data.
    ids = db.execute(
        "SELECT "
        + ",".join(cols)
        + ",p_final FROM features JOIN pred USING(SK_ID_CURR) ORDER BY SK_ID_CURR LIMIT 2048"
    ).fetchall()
    X = np.array(
        [
            [
                cats[k].index(x)
                if k in cats and x in cats[k]
                else np.nan
                if k in cats or x is None
                else float(x)
                for k, x in zip(cols, row)
            ]
            for row in ids
        ]
    )
    p = model.predict(X, num_threads=2)
    pred = expit(cal["platt_a"] + cal["platt_b"] * logit(np.clip(p, 1e-6, 1 - 1e-6)))
    error = float(np.max(np.abs(pred - np.array([r[-1] for r in ids]))))
    print("Held out", len(ids), "max PD error", error, flush=True)
    if len(ids) != 2048 or not error < 1e-5:
        raise ValueError("NB02 parity failed")
    anchor = db.execute(
        "SELECT avg(p_final),median(PTI) FROM dev JOIN features USING(SK_ID_CURR) WHERE PTI>0"
    ).fetchone()
    stats = {}
    for flag in (True, False):
        extra = ",AMT_CREDIT/AMT_GOODS_PRICE" if flag else ""
        vals = db.execute(f"""SELECT AMT_CREDIT, AMT_ANNUITY/AMT_INCOME_TOTAL,AMT_ANNUITY/AMT_CREDIT{extra}
           FROM features WHERE SPLIT='dev' AND ECON_VALID AND coalesce(AMT_GOODS_PRICE>0,false)={flag}""").fetchnumpy()
        values = np.column_stack(list(vals.values()))
        print(flag, values.shape)
        if len(values) >= 30:
            stats[str(flag)] = support_stats(values)
    assert stats and anchor[0]
    from backend.export_terms import export_terms

    OUT.mkdir(parents=True, exist_ok=True)
    export_terms(folder, db, OUT)
    db.close()
    bundle = {
        "cal": cal,
        "cols": cols,
        "cats": cats,
        "anchor": anchor,
        "grid": grid,
        "stats": stats,
        "model": native,
        "max_error": error,
    }
    payload = json.dumps(bundle, allow_nan=False).encode()
    OUT.mkdir(parents=True, exist_ok=True)
    temp = folder / "model.json"
    temp.write_bytes(payload)
    temp.replace(OUT / "model.json")
    print("Bundle", hashlib.sha256(payload).hexdigest())


if __name__ == "__main__":
    with tempfile.TemporaryDirectory(dir=ROOT / "data") as tmp:
        export(Path(tmp))

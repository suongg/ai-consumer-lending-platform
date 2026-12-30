"""Validate NB02B against all Test records before publishing local artifacts."""

import json
import zipfile

import numpy as np

from packages.lending_engine.terms import TermModel, train_support


def export_terms(folder, db, out):
    with zipfile.ZipFile(out.parents[2] / "results nb02b.zip") as z:

        def read(name):
            (path,) = [p for p in z.namelist() if p.endswith("/" + name)]
            return z.read(path)

        def config(name):
            return json.loads(read(name + ".json"))

        for table in (
            "historical_dev_oof_audit",
            "current_term_estimates",
            "current_term_probabilities",
        ):
            file = folder / (table + ".parquet")
            file.write_bytes(read(file.name))
            db.from_parquet(str(file)).create_view(table)
        (folder / "term.cbm").write_bytes(read("final_catboost.cbm"))
        terms = config("term_vocabulary")["terms"]
        historical = db.execute(
            "SELECT AMT_CREDIT c,AMT_ANNUITY a,SK_ID_CURR id FROM historical_dev_oof_audit"
        ).fetchnumpy()
        values = train_support(
            historical["c"], historical["a"], historical["id"], config("config")
        )
        np.savez(
            folder / "term.npz",
            terms=terms,
            temperature=config("calibration_spec")["temperature"],
            **values,
        )
    model = TermModel(folder)
    test = db.execute("""SELECT f.AMT_CREDIT c,f.AMT_ANNUITY a,t.*,p.* FROM features f
      JOIN current_term_estimates t USING(SK_ID_CURR) JOIN current_term_probabilities p USING(SK_ID_CURR)
      WHERE f.SPLIT='test' AND t.SPLIT='test'""").fetchnumpy()
    if len(test["c"]) != 55647:
        raise ValueError("Test size mismatch")
    p, summary = model.predict(test["c"].astype(float), test["a"].astype(float))
    error = np.abs(p - np.column_stack([test[f"p_term_{n}"] for n in terms])).max()
    mismatches = {
        k: int((~np.isclose(v, test[k], rtol=0, atol=2e-6)).sum())
        for k, v in summary.items()
    }
    print(
        "NB02B Test",
        len(p),
        "max probability error",
        error,
        "mismatches",
        mismatches,
        flush=True,
    )
    if not error < 2e-6 or any(mismatches.values()):
        raise ValueError("NB02B parity failed")
    for name in ("term.cbm", "term.npz"):
        (folder / name).replace(out / name)

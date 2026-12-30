"""NB02B CatBoost distributions and development-only coverage diagnostics."""

import hashlib
from functools import lru_cache
from pathlib import Path

import numpy as np
from catboost import CatBoostClassifier
from scipy.spatial import cKDTree

ROOT = Path(__file__).resolve().parents[2] / "artifacts/models"


def frame(c, a):
    with np.errstate(divide="ignore", invalid="ignore"):
        x = np.column_stack([np.log(c), np.log(a), np.log(np.asarray(c) / a)])
    x[~np.isfinite(x)] = np.nan
    return x


def train_support(c, a, customers, cfg):
    x = frame(c, a)
    z = x[:, [0, 2]]
    center = np.median(z, axis=0)
    scale = np.maximum(
        np.quantile(z, 0.75, axis=0) - np.quantile(z, 0.25, axis=0), 1e-6
    )
    unique = np.unique((z - center) / scale, axis=0)
    k = cfg["neighbors"]
    distances = cKDTree(unique).query(unique, k=[k + 1])[0][:, 0]
    cutoff = max(np.quantile(distances, cfg["distance_reference_quantile"]), 1e-8)
    edges = np.quantile(z, np.linspace(0, 1, cfg["bins"] + 1)[1:-1], axis=0)
    keys = np.sum(z[:, None, :] >= edges, axis=1)
    cells = np.zeros((cfg["bins"], cfg["bins"], 2), int)
    for i, j in np.ndindex(cells.shape[:2]):
        mask = (keys[:, 0] == i) & (keys[:, 1] == j)
        cells[i, j] = [mask.sum(), len(np.unique(customers[mask]))]
    return {
        "center": center,
        "scale": scale,
        "points": unique,
        "k": k,
        "cutoff": cutoff,
        "edges": edges,
        "cells": cells,
        "bounds": np.quantile(x, cfg["support_quantiles"], axis=0),
        "minimum": [cfg["min_cell_records"], cfg["min_cell_customers"]],
        "mass": cfg["min_feasible_mass"],
    }


class TermModel:
    def __init__(self, folder):
        model = folder / "term.cbm"
        stats = folder / "term.npz"
        self.digest = hashlib.sha256(
            model.read_bytes() + stats.read_bytes()
        ).hexdigest()
        with np.load(stats, allow_pickle=False) as f:
            self.d = dict(f)
        self.tree = cKDTree(self.d.pop("points"))
        self.model = CatBoostClassifier().load_model(str(model))
        self.terms = self.d["terms"]
        if not np.array_equal(
            self.model.classes_, self.terms
        ) or self.model.feature_names_ != [
            "log_credit",
            "log_annuity",
            "log_credit_annuity",
        ]:
            raise ValueError("NB02B vocabulary mismatch")

    def predict(self, c, a):
        d = self.d
        x = frame(c, a)
        p = np.maximum(self.model.predict_proba(x, thread_count=2), 1e-12)
        p /= p.sum(axis=1, keepdims=True)
        z = x[:, [0, 2]]
        i, j = np.sum(z[:, None, :] >= d["edges"], axis=1).T
        counts = d["cells"][i, j]
        valid = np.isfinite(z).all(axis=1)
        dist = np.full(len(x), np.inf)
        dist[valid] = self.tree.query(
            (z[valid] - d["center"]) / d["scale"], k=[int(d["k"])]
        )[0][:, 0]
        lo, hi = d["bounds"]
        ok = (
            ((x >= lo) & (x <= hi)).all(axis=1)
            & (counts >= d["minimum"]).all(axis=1)
            & (dist <= d["cutoff"])
        )
        mass = (
            p
            * (
                np.asarray(a)[:, None] * self.terms
                >= np.asarray(c)[:, None] * (1 - 1e-9)
            )
        ).sum(axis=1)
        cumulative = np.cumsum(p, axis=1)
        return p, {
            "term_" + k: self.terms[(cumulative < q).sum(axis=1)]
            for k, q in [("lower", 0.05), ("point", 0.5), ("upper", 0.95)]
        } | {
            "feasible_probability_mass": mass,
            "term_support_ok": ok,
            "nb03_eligible": ok & (mass >= d["mass"]),
        }

    def estimate(self, c, a):
        probabilities, summary = self.predict([c], [a])
        info = {k: v[0].item() for k, v in summary.items()}
        p = probabilities[0]
        weights = {
            "raw": p,
            "feasible_only": p * (a * self.terms >= c * (1 - 1e-9)),
            "stress_T0.5": p**2,
            "stress_T2": p**0.5,
            "nb02b_temperature_descriptive": p ** (1 / float(self.d["temperature"])),
        }
        return info, weights


@lru_cache(maxsize=1)
def term_model():
    return TermModel(ROOT)

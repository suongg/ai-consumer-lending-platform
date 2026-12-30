"""NB02 + NB02B inference and the primary NB04 grid."""

import hashlib
import json
from functools import lru_cache
from pathlib import Path
from threading import Lock

import lightgbm as lgb
import numpy as np
from scipy.special import expit, logit

from .features.contract import matrix
from .terms import term_model

RATIOS = np.array([0.5, 0.6, 0.7, 0.8, 0.9, 1.0])
LOCK = Lock()


@lru_cache(maxsize=1)
def bundle():
    raw = (
        Path(__file__).resolve().parents[2] / "artifacts/models/model.json"
    ).read_bytes()
    data = json.loads(raw)
    model = lgb.Booster(model_str=data.pop("model"))
    if (
        model.feature_name() != data["cols"]
        or len(data["grid"]) != 87
        or data["max_error"] >= 1e-5
    ):
        raise ValueError("Invalid inference package")
    return data, model, hashlib.sha256(raw).hexdigest()


def support(stats, credit, payment, income, goods):
    x = np.log(
        np.column_stack([credit, payment / income, payment / credit, credit / goods])
    )
    lo, hi = np.array(stats["bounds"])
    idx = np.sum(x[:, None, :] >= np.array(stats["edges"])[None, :, :], axis=1)
    counts = np.asarray(stats["counts"])[np.ravel_multi_index(idx.T, (10,) * 4)]
    return ((x >= lo) & (x <= hi)).all(axis=1) & (counts >= 30)


def factor(n, annual):
    rate = np.expm1(np.log1p(annual) / 12)
    return -np.expm1(-n * np.log1p(rate)) / rate if rate else n


def score(app):
    data, model, digest = bundle()
    c, a, income, goods = [app[k] for k in ("credit", "payment", "income", "goods")]
    terms = term_model()
    summary, weights = terms.estimate(c, a)
    n = summary["term_point"]
    digest = hashlib.sha256((digest + terms.digest + "nb04-v2").encode()).hexdigest()
    X = matrix(app, data, RATIOS)
    with LOCK:
        raw = model.predict(X, num_threads=1)
    cal = data["cal"]
    probs = expit(cal["platt_a"] + cal["platt_b"] * logit(np.clip(raw, 1e-6, 1 - 1e-6)))
    p = float(probs[-1])
    if not np.isfinite(probs).all():
        raise ValueError("Invalid prediction")
    result = {
        "pd": p,
        "term": summary,
        "features": int(np.isfinite(X[-1]).sum()),
        "total": len(data["cols"]),
        "digest": digest,
        "action": "REVIEW",
        "recommended": None,
        "scenarios": 0,
        "alternatives": [],
        "reason": "OUTSIDE_SUPPORT",
    }
    if not summary["nb03_eligible"]:
        return {
            **result,
            "reason": "TERM_SUPPORT" if not summary["term_support_ok"] else "TERM_MASS",
        }
    stats = data["stats"]["True"]
    principal = c * RATIOS
    base = a * RATIOS
    allowed = support(stats, principal, base, income, goods)
    if not allowed[-1]:
        return result
    low, high = 0.0, a / c
    for _ in range(48):
        mid = (low + high) / 2
        if (a / c) * (-np.expm1(-n * np.log1p(mid)) / mid) > 1:
            low = mid
        else:
            high = mid
    annual = np.expm1(12 * np.log1p((low + high) / 2)) if n * a / c > 1 + 1e-9 else 0.0
    anchor, pti = data["anchor"]
    utilities = []
    for spec in data["grid"]:
        shift = float(spec["price_delta"])
        payment = base.copy()
        valid = allowed.copy()
        if shift:
            if annual + shift < 0:
                valid[:-1] = False
            else:
                payment[:-1] = principal[:-1] / factor(n, annual + shift)
                valid &= support(stats, principal, payment, income, goods)
        beta = float(spec["beta"] or 0)
        if spec["model"] == "L1":
            risk = expit(logit(p) + beta * np.log(RATIOS))
        elif spec["model"] == "L2":
            delta = (expit(logit(anchor) + beta * np.log(0.8)) - anchor) / np.log(0.8)
            risk = p + delta * np.log(RATIOS)
        elif spec["model"] == "L3":
            gamma = beta * np.log(0.8) / (-0.2 * pti)
            risk = expit(logit(p) + gamma * (a / income) * (RATIOS - 1))
        elif spec["model"] == "NB02":
            risk = probs
        else:
            raise ValueError("Unknown scenario")
        kind = spec["term"]
        funding = float(spec["funding"])
        if kind in weights:
            w = weights[kind]
            pv = payment * np.average(factor(terms.terms, funding), weights=w)
        else:
            pv = payment * factor(summary["term_" + kind], funding)
        cost = (
            float(spec["fixed_share"]) * c + float(spec["variable_share"]) * principal
        )
        basis = pv if spec["loss_basis"] == "scheduled_pv" else principal
        q = float(spec["q80"]) ** ((1 - RATIOS) / 0.2)
        u = q * (
            pv
            - principal
            - cost
            - float(spec["severity"]) * basis * np.clip(risk, 1e-6, 1 - 1e-6)
        )
        utilities.append(np.r_[0.0, np.where(valid, u, -np.inf)])
    u = np.vstack(utilities)
    worst = (u.max(axis=1, keepdims=True) - u).max(axis=0)
    ratios = [0, 50, 60, 70, 80, 90, 100]
    best = ratios[int(np.argmin(worst))]
    alternatives = [
        {"percent": k, "regret": float(v) if np.isfinite(v) else None}
        for k, v in zip(ratios, worst, strict=True)
    ]
    return {
        **result,
        "scenarios": len(u),
        "action": (
            "KEEP" if best == 100 else "NO_LOAN" if not best else f"REDUCE_{best}"
        ),
        "recommended": round(c * best / 100, 4),
        "alternatives": alternatives,
        "reason": "NB04_MMR",
    }

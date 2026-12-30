"""NB02 scoring and NB04 minimax adapted to a supplied, fixed contractual term."""

import hashlib
import json
from functools import lru_cache
from pathlib import Path
from threading import Lock

import lightgbm as lgb
import numpy as np
from scipy.optimize import brentq
from scipy.special import expit, logit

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
    c, a, income, goods, n = [
        app[k] for k in ("credit", "payment", "income", "goods", "periods")
    ]
    ext = [app[k] for k in ("ext1", "ext2", "ext3") if app.get(k) is not None]
    fields = {
        "AMT_INCOME_TOTAL": income,
        "AMT_GOODS_PRICE": goods,
        "ANNUITY_CREDIT_RATIO": a / c,
        "EXT_SOURCE_COUNT": len(ext),
        "EXT_MEAN": np.mean(ext) if ext else None,
    }
    for i in (1, 2, 3):
        fields[f"EXT_SOURCE_{i}"] = app.get(f"ext{i}")
    rows = []
    for s in RATIOS:
        fields.update(
            AMT_CREDIT=c * s,
            AMT_ANNUITY=a * s,
            PTI=a * s / income,
            CREDIT_INCOME_RATIO=c * s / income,
            CREDIT_GOODS_RATIO=c * s / goods,
        )
        rows.append([fields.get(k) for k in data["cols"]])
    X = np.asarray(rows, dtype=float)
    with LOCK:
        raw = model.predict(X, num_threads=1)
    cal = data["cal"]
    probs = expit(cal["platt_a"] + cal["platt_b"] * logit(np.clip(raw, 1e-6, 1 - 1e-6)))
    p = float(probs[-1])
    if not np.isfinite(probs).all():
        raise ValueError("Invalid prediction")
    result = {
        "pd": p,
        "features": int(np.isfinite(X[-1]).sum()),
        "total": len(data["cols"]),
        "digest": digest,
        "action": "REVIEW",
        "recommended": None,
        "scenarios": 0,
        "alternatives": [],
        "reason": "OUTSIDE_SUPPORT",
    }
    stats = data["stats"]["True"]
    principal = c * RATIOS
    base = a * RATIOS
    allowed = support(stats, principal, base, income, goods)
    if not allowed[-1]:
        return result
    if n * a < c or factor(n, 100) * a > c:
        return {**result, "reason": "TERM_PAYMENT"}
    annual = brentq(lambda rate: factor(n, rate) * a - c, 0, 100)
    anchor, pti = data["anchor"]
    utilities = []
    for spec in data["grid"]:
        # All term sensitivity rows collapse to the known input term.
        shift = float(spec["price_delta"])
        if annual + shift < 0:
            return {**result, "reason": "TERM_PAYMENT"}
        payment = base if not shift else principal / factor(n, annual + shift)
        valid = support(stats, principal, payment, income, goods)
        if not valid[-1]:
            return {**result, "reason": "PRICING_SUPPORT"}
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
        pv = payment * factor(n, float(spec["funding"]))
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
        "reason": "FIXED_TERM_MMR",
    }

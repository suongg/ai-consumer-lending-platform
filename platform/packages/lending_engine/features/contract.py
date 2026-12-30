"""Map an NB01 snapshot or hand-entered fields to the ordered NB02 matrix."""

import math

import numpy as np

BASE = {
    "AMT_CREDIT": "credit",
    "AMT_ANNUITY": "payment",
    "AMT_INCOME_TOTAL": "income",
    "AMT_GOODS_PRICE": "goods",
    **{f"EXT_SOURCE_{i}": f"ext{i}" for i in range(1, 4)},
}
DERIVED = {
    "AGE_YEARS",
    "EMPLOYED_YEARS",
    "PTI",
    "CREDIT_INCOME_RATIO",
    "ANNUITY_CREDIT_RATIO",
    "CREDIT_GOODS_RATIO",
    "EXT_SOURCE_COUNT",
    "EXT_MEAN",
}


def prepare(app, data):
    fields = app.get("features", {}).copy()
    unknown = fields.keys() - set(data["cols"])
    if unknown or fields.keys() & BASE.keys():
        raise ValueError(
            "Trường không hợp lệ hoặc trùng lặp: "
            + ", ".join(sorted(unknown | fields.keys() & BASE.keys()))
        )
    fields.update({k: app.get(v) for k, v in BASE.items()})
    for k, x in fields.items():
        if x is None:
            continue
        if k in data["cats"]:
            if x == "XNA" or (k == "NAME_FAMILY_STATUS" and x == "Unknown"):
                fields[k] = None
            elif x not in data["cats"][k]:
                raise ValueError("Danh mục không hợp lệ: " + k)
            else:
                fields[k] = data["cats"][k].index(x)
        elif type(x) not in (int, float) or not math.isfinite(x) or abs(x) > 1e18:
            raise ValueError("Giá trị số không hợp lệ: " + k)
    if fields.get("DAYS_EMPLOYED") == 365243:
        fields["DAYS_EMPLOYED"] = None
        fields["FLAG_DAYS_EMPLOYED_ANOM"] = 1
    elif fields.get("DAYS_EMPLOYED") is not None:
        fields["FLAG_DAYS_EMPLOYED_ANOM"] = 0
    for key, target in [
        ("DAYS_BIRTH", "AGE_YEARS"),
        ("DAYS_EMPLOYED", "EMPLOYED_YEARS"),
    ]:
        fields[target] = -fields[key] / 365.25 if fields.get(key) is not None else None
    ext = [
        fields[f"EXT_SOURCE_{i}"]
        for i in range(1, 4)
        if fields[f"EXT_SOURCE_{i}"] is not None
    ]
    fields.update(
        EXT_SOURCE_COUNT=len(ext), EXT_MEAN=sum(ext) / len(ext) if ext else None
    )
    return fields


def matrix(app, data, ratios):
    fields = prepare(app, data)
    c, a, inc, g = app["credit"], app["payment"], app["income"], app["goods"]
    result = []
    for s in ratios:
        fields.update(
            AMT_CREDIT=c * s,
            AMT_ANNUITY=a * s,
            PTI=a * s / inc,
            CREDIT_INCOME_RATIO=c * s / inc,
            ANNUITY_CREDIT_RATIO=a / c,
            CREDIT_GOODS_RATIO=c * s / g,
        )
        result.append([fields.get(k) for k in data["cols"]])
    return np.asarray(result, dtype=float)

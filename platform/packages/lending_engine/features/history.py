"""NB01 as-of history. SQL identifiers below are constants, never request input."""

from pathlib import Path

import duckdb

STORE = Path(__file__).resolve().parents[3] / "data/history.duckdb"
SOURCES = {
    "previous_application": "SK_ID_CURR SK_ID_PREV DAYS_DECISION NAME_CONTRACT_STATUS NAME_CONTRACT_TYPE AMT_CREDIT AMT_ANNUITY AMT_APPLICATION CNT_PAYMENT",
    "bureau": "SK_ID_CURR SK_ID_BUREAU DAYS_CREDIT CREDIT_ACTIVE CREDIT_DAY_OVERDUE AMT_CREDIT_MAX_OVERDUE CNT_CREDIT_PROLONG AMT_CREDIT_SUM AMT_CREDIT_SUM_DEBT AMT_CREDIT_SUM_OVERDUE",
    "bureau_balance": "SK_ID_BUREAU MONTHS_BALANCE STATUS",
    "installments_payments": "SK_ID_CURR DAYS_INSTALMENT DAYS_ENTRY_PAYMENT AMT_INSTALMENT AMT_PAYMENT",
    "POS_CASH_balance": "SK_ID_CURR SK_ID_PREV MONTHS_BALANCE SK_DPD SK_DPD_DEF CNT_INSTALMENT_FUTURE",
    "credit_card_balance": "SK_ID_CURR SK_ID_PREV MONTHS_BALANCE AMT_BALANCE AMT_CREDIT_LIMIT_ACTUAL SK_DPD SK_DPD_DEF AMT_DRAWINGS_CURRENT AMT_PAYMENT_CURRENT",
}
SPECS = {
    "PREV": "SK_ID_PREV:count APPROVED:sum,mean REFUSED:sum,mean IS_CASH:sum AMT_CREDIT:mean,max,sum AMT_ANNUITY:mean,max CREDIT_APP_RATIO:mean CNT_PAYMENT:mean DAYS_DECISION:max,min",
    "BUR": "SK_ID_BUREAU:count ACTIVE:sum CLOSED:sum CREDIT_DAY_OVERDUE:max,mean AMT_CREDIT_MAX_OVERDUE:max CNT_CREDIT_PROLONG:sum AMT_CREDIT_SUM:sum,mean AMT_CREDIT_SUM_DEBT:sum AMT_CREDIT_SUM_OVERDUE:sum DAYS_CREDIT:min,max BB_LATE:sum BB_RECORD_COUNT:sum BB_SEV_MAX:max",
    "INS": "DPD:mean,max,sum DBD:mean LATE:sum,mean UNOBS:sum,mean MISSED_PAYMENT_RECORD:sum,mean PAY_RATIO:mean,min PAY_DIFF:sum DAYS_INSTALMENT:count",
    "POS": "SK_ID_PREV:nunique MONTHS_BALANCE:count SK_DPD:mean,max,sum SK_DPD_DEF:mean,max CNT_INSTALMENT_FUTURE:min,mean",
    "CC": "SK_ID_PREV:nunique MONTHS_BALANCE:count AMT_BALANCE:mean,max UTIL:mean,max SK_DPD:mean,max SK_DPD_DEF:max AMT_DRAWINGS_CURRENT:mean AMT_PAYMENT_CURRENT:mean",
}
VIEWS = """
CREATE TEMP VIEW src_PREV AS SELECT *,
 CASE WHEN NAME_CONTRACT_STATUS='Approved' THEN 1 ELSE 0 END APPROVED,
 CASE WHEN NAME_CONTRACT_STATUS='Refused' THEN 1 ELSE 0 END REFUSED,
 CASE WHEN NAME_CONTRACT_TYPE='Cash loans' THEN 1 ELSE 0 END IS_CASH,
 AMT_CREDIT/IF(AMT_APPLICATION>0,AMT_APPLICATION,NULL) CREDIT_APP_RATIO
 FROM previous_application WHERE DAYS_DECISION<0;
CREATE TEMP VIEW src_BUR AS SELECT b.*,bb.* EXCLUDE(SK_ID_BUREAU),
 CASE WHEN CREDIT_ACTIVE='Active' THEN 1 ELSE 0 END AS ACTIVE,
 CASE WHEN CREDIT_ACTIVE='Closed' THEN 1 ELSE 0 END AS CLOSED
 FROM bureau b LEFT JOIN (
 SELECT SK_ID_BUREAU,count(*) BB_RECORD_COUNT,
 sum(CASE WHEN STATUS IN ('1','2','3','4','5') THEN 1 ELSE 0 END) BB_LATE,
 max(try_cast(STATUS AS DOUBLE)) BB_SEV_MAX FROM bureau_balance
 WHERE MONTHS_BALANCE<0 GROUP BY SK_ID_BUREAU
 ) bb USING(SK_ID_BUREAU) WHERE DAYS_CREDIT<0;
CREATE TEMP VIEW src_INS AS SELECT DAYS_INSTALMENT,SK_ID_CURR,
 IF(DAYS_ENTRY_PAYMENT<0,greatest(DAYS_ENTRY_PAYMENT-DAYS_INSTALMENT,0),NULL) DPD,
 IF(DAYS_ENTRY_PAYMENT<0,greatest(DAYS_INSTALMENT-DAYS_ENTRY_PAYMENT,0),NULL) DBD,
 IF(DAYS_ENTRY_PAYMENT<0,(DAYS_ENTRY_PAYMENT>DAYS_INSTALMENT)::INT,NULL) AS LATE,
 IF(DAYS_ENTRY_PAYMENT<0,0,1) UNOBS,
 (DAYS_ENTRY_PAYMENT IS NULL)::INT MISSED_PAYMENT_RECORD,
 IF(DAYS_ENTRY_PAYMENT<0 AND AMT_INSTALMENT>0,AMT_PAYMENT/AMT_INSTALMENT,NULL) PAY_RATIO,
 IF(DAYS_ENTRY_PAYMENT<0,AMT_INSTALMENT-AMT_PAYMENT,NULL) PAY_DIFF
 FROM installments_payments WHERE DAYS_INSTALMENT<0;
CREATE TEMP VIEW src_POS AS SELECT * FROM POS_CASH_balance WHERE MONTHS_BALANCE<0;
CREATE TEMP VIEW src_CC AS SELECT *,
 AMT_BALANCE/IF(AMT_CREDIT_LIMIT_ACTUAL>0,AMT_CREDIT_LIMIT_ACTUAL,NULL) UTIL
 FROM credit_card_balance WHERE MONTHS_BALANCE<0;
"""


def expressions(spec):
    result = {}
    for item in SPECS[spec].split():
        col, stats = item.split(":")
        for stat in stats.split(","):
            fn = {"mean": "avg", "nunique": "count"}.get(stat, stat)
            expr = f"{fn}({'distinct ' if stat == 'nunique' else ''}{col})"
            result[f"{spec}_{col}_{stat.upper()}"] = expr
    return result


def aggregate(db):
    db.execute(VIEWS)
    cols = []
    joins = []
    for name in SPECS:
        fields = expressions(name)
        select = ",".join(f"{expr}::DOUBLE AS {key}" for key, expr in fields.items())
        db.execute(
            f"CREATE TEMP TABLE agg_{name} AS SELECT SK_ID_CURR,{select} FROM src_{name} GROUP BY SK_ID_CURR"
        )
        joins.append(f"LEFT JOIN agg_{name} USING(SK_ID_CURR)")
        present = f"agg_{name}.SK_ID_CURR IS NOT NULL"
        for key in fields:
            cols.append(
                f"IF({present},{key},0) AS {key}"
                if key.endswith(("_SUM", "_COUNT", "_NUNIQUE"))
                else key
            )
        if name == "BUR":
            cols.extend(
                [
                    "BUR_AMT_CREDIT_SUM_DEBT_SUM/IF(BUR_AMT_CREDIT_SUM_SUM>0,BUR_AMT_CREDIT_SUM_SUM,NULL) AS BUR_DEBT_CREDIT_RATIO",
                    "BUR_BB_LATE_SUM/IF(BUR_BB_RECORD_COUNT_SUM>0,BUR_BB_RECORD_COUNT_SUM,NULL) AS BUR_LATE_RATE",
                ]
            )
        cols.append(f"({present})::INT AS HAS_{name}")
    db.execute(
        "CREATE TABLE history AS SELECT ids.SK_ID_CURR,"
        + ",".join(cols)
        + " FROM ids "
        + " ".join(joins)
    )
    db.execute("CREATE UNIQUE INDEX history_id ON history(SK_ID_CURR)")


def empty_history(names):
    return {
        k: 0
        if k.startswith("HAS_") or k.endswith(("_SUM", "_COUNT", "_NUNIQUE"))
        else None
        for k in names
    }


def lookup(customer, names, store=STORE):
    if customer is None:
        return empty_history(names), "NO_HISTORY"
    if not store.is_file():
        raise ValueError("Chưa nạp nguồn lịch sử. Không thể tra cứu mã này.")
    with duckdb.connect(str(store), read_only=True) as db:
        result = db.execute(
            "SELECT * EXCLUDE(SK_ID_CURR) FROM history WHERE SK_ID_CURR=?", [customer]
        )
        keys = [d[0] for d in result.description]
        row = result.fetchone()
        if not row:
            raise ValueError(
                "Không tìm thấy mã trong nguồn lịch sử. Kiểm tra lại SK_ID_CURR."
            )
        if keys != names:
            raise ValueError("Cấu trúc lịch sử khác phiên bản NB01.")
        return dict(zip(keys, row, strict=True)), db.execute(
            "SELECT source FROM metadata"
        ).fetchone()[0]


def from_records(records, names):
    """One anonymous customer, six source arrays. No raw records persisted."""
    import json

    if set(records) != set(SOURCES) or sum(map(len, records.values())) > 20000:
        raise ValueError(
            "Cần đủ 6 bảng lịch sử của một khách hàng, tối đa 20.000 dòng."
        )
    customers = set()
    bureau_ids = set()
    with duckdb.connect(config={"threads": 1}) as db:
        for table, cols in SOURCES.items():
            schema = {}
            for col in cols.split():
                schema[col] = (
                    "VARCHAR"
                    if col
                    in (
                        "NAME_CONTRACT_STATUS",
                        "NAME_CONTRACT_TYPE",
                        "CREDIT_ACTIVE",
                        "STATUS",
                    )
                    else "BIGINT"
                    if col.startswith("SK_ID_")
                    else "DOUBLE"
                )
            for row in records[table]:
                if not schema.keys() <= row.keys():
                    raise ValueError("Thiếu cột trong bảng " + table)
                for k, t in schema.items():
                    v = row[k]
                    if t == "BIGINT" and (type(v) is not int or v <= 0):
                        raise ValueError("Mã không hợp lệ: " + k)
                    if (
                        t == "DOUBLE"
                        and v is not None
                        and (type(v) not in (float, int) or not abs(v) < 1e18)
                    ):
                        raise ValueError("Giá trị không hợp lệ: " + k)
                if "SK_ID_CURR" in schema:
                    customers.add(row["SK_ID_CURR"])
                if table == "bureau":
                    if row["SK_ID_BUREAU"] in bureau_ids:
                        raise ValueError("Trùng mã khoản vay bureau.")
                    bureau_ids.add(row["SK_ID_BUREAU"])
                if table == "bureau_balance" and row["SK_ID_BUREAU"] not in bureau_ids:
                    raise ValueError("Dư nợ không thuộc hồ sơ này.")
            db.execute(
                f"CREATE TEMP TABLE {table} AS SELECT unnest(from_json(?,?),recursive:=true)",
                [json.dumps(records[table], allow_nan=False), json.dumps([schema])],
            )
        if len(customers) > 1:
            raise ValueError("Tệp chứa nhiều mã khách hàng.")
        db.execute(
            "CREATE TEMP TABLE ids AS SELECT ? AS SK_ID_CURR",
            [next(iter(customers), 1)],
        )
        aggregate(db)
        if db.table("history").columns[1:] != names:
            raise ValueError("Cấu trúc lịch sử khác NB01.")
        return dict(
            zip(
                names,
                db.execute("SELECT * EXCLUDE(SK_ID_CURR) FROM history").fetchone(),
                strict=True,
            )
        ), "RAW_CUSTOMER"

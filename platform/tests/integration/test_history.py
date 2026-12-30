import json
import unittest
from pathlib import Path

from packages.lending_engine.features.history import (
    SOURCES,
    empty_history,
    from_records,
    lookup,
)

NAMES = json.loads(Path("artifacts/models/model.json").read_text())["cols"][126:]


class HistoryTest(unittest.TestCase):
    def setUp(self):
        self.tables = {k: [] for k in SOURCES}

    def add(self, table, **fields):
        row = {k: None for k in SOURCES[table].split()}
        if "SK_ID_CURR" in row:
            row["SK_ID_CURR"] = 123456
        row.update(fields)
        self.tables[table].append(row)

    def test_as_of(self):
        self.add("previous_application", SK_ID_PREV=1, DAYS_DECISION=0, AMT_CREDIT=100)
        self.add(
            "bureau",
            SK_ID_BUREAU=21,
            DAYS_CREDIT=-1,
            AMT_CREDIT_SUM=50,
            AMT_CREDIT_SUM_DEBT=20,
        )
        for month, status in [(-1, "2"), (-2, "C"), (0, "4")]:
            self.add(
                "bureau_balance", SK_ID_BUREAU=21, MONTHS_BALANCE=month, STATUS=status
            )
        for day in (0, None):
            self.add(
                "installments_payments",
                DAYS_INSTALMENT=-4,
                DAYS_ENTRY_PAYMENT=day,
                AMT_PAYMENT=100,
                AMT_INSTALMENT=100,
            )
        for month in (-1, -2):
            self.add("POS_CASH_balance", SK_ID_PREV=3, MONTHS_BALANCE=month)
        self.add(
            "credit_card_balance",
            SK_ID_PREV=9,
            MONTHS_BALANCE=-1,
            AMT_BALANCE=20,
            AMT_CREDIT_LIMIT_ACTUAL=0,
        )
        h, _ = from_records(self.tables, NAMES)
        self.assertEqual(len(h), 72)
        self.assertEqual(h["PREV_AMT_CREDIT_SUM"], 0)
        self.assertEqual(h["BUR_LATE_RATE"], 0.5)
        self.assertEqual(h["BUR_DEBT_CREDIT_RATIO"], 0.4)
        self.assertEqual(h["INS_UNOBS_SUM"], 2)
        self.assertEqual(h["INS_MISSED_PAYMENT_RECORD_SUM"], 1)
        self.assertIsNone(h["INS_PAY_DIFF_SUM"])
        self.assertEqual(h["POS_SK_ID_PREV_NUNIQUE"], 1)
        self.assertIsNone(h["CC_UTIL_MAX"])

    def test_absence(self):
        self.assertEqual(from_records(self.tables, NAMES)[0], empty_history(NAMES))
        self.add("installments_payments", DAYS_INSTALMENT=-4, SK_ID_CURR=12)
        self.add("installments_payments", DAYS_INSTALMENT=-1, SK_ID_CURR=13)
        with self.assertRaises(ValueError):
            from_records(self.tables, NAMES)

    def test_lookup(self):
        values, source = lookup(100992, NAMES)
        self.assertEqual(len(values), 72)
        self.assertIn(source, ["RAW_NB01", "NB01_SNAPSHOT"])
        with self.assertRaises(ValueError):
            lookup(999999, NAMES)

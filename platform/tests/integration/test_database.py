"""Run from platform with python -m unittest discover -s tests/integration."""
import unittest
from uuid import uuid4

from sqlalchemy import text
from sqlalchemy.exc import IntegrityError

from backend.app.core.database import build_engine


class LendingIntegrity(unittest.TestCase):
    def setUp(self):
        db = build_engine().connect()
        self.addCleanup(db.close)
        self.addCleanup(db.begin().rollback)
        self.db = db
        self.ids = {key: uuid4() for key in (
            'branch', 'maker', 'checker', 'customer', 'case', 'other',
            'input', 'bundle', 'run', 'task', 'proposal'
        )}
        for statement in (
            "INSERT INTO branch VALUES (:branch, :branch, 'Demo')",
            "INSERT INTO staff (id,subject,display_name) VALUES (:maker,:maker,'A'),(:checker,:checker,'B')",
            "INSERT INTO customer (id,external_ref,display_name) VALUES (:customer,:customer,'Demo')",
            """INSERT INTO loan_case (id,case_ref,branch_id,owner_id,customer_id)
               VALUES (:case,:case,:branch,:maker,:customer),(:other,:other,:branch,:maker,:customer)""",
            """INSERT INTO input_version (id,case_id,version,principal,unit,as_of,snapshot)
               VALUES (:input,:case,1,120000000,'VND',now(),'{}')""",
            "INSERT INTO bundle VALUES (:bundle,'fixture',:bundle,'TEST')",
            """INSERT INTO analysis_run (id,input_id,case_id,bundle_id,unit,mode,status)
               VALUES (:run,:input,:case,:bundle,'VND','SIMULATOR','DONE')""",
            "UPDATE loan_case SET active_run_id=:run WHERE id=:case",
            """INSERT INTO review_task (id,case_id,run_id,status,reason)
               VALUES (:task,:case,:run,'OPEN','Demo')""",
            """INSERT INTO proposal (id,run_id,maker_id,amount,unit)
               VALUES (:proposal,:run,:maker,96000000,'VND')""",
        ):
            self.execute(statement)

    def execute(self, sql):
        return self.db.execute(text(sql), self.ids)

    def rejected(self, sql, code):
        with self.assertRaises(IntegrityError) as error:
            with self.db.begin_nested():
                self.execute(sql)
        self.assertEqual(error.exception.orig.sqlstate, code)

    def test_case_and_review(self):
        self.rejected("UPDATE loan_case SET active_run_id=:run WHERE id=:other", "23503")
        self.rejected("UPDATE input_version SET version=2 WHERE id=:input", "23514")
        self.rejected("""INSERT INTO review_task(case_id,run_id,status,reason)
                         VALUES (:case,:run,'CLAIMED','Test')""", "23505")
        self.rejected("INSERT INTO alternative(run_id,ratio) VALUES (:run,0.55)", "23514")

    def test_decision(self):
        sql = """INSERT INTO decision(task_id,run_id,proposal_id,maker_id,checker_id,
                 outcome,amount,unit,basis,source,policy_version)
                 VALUES (:task,:run,:proposal,:maker,:checker,'APPROVED',
                         96000000,'VND','Test','STAFF','v1')"""
        self.rejected(sql.replace(':checker', ':maker'), '23514')
        self.rejected(sql.replace("'VND'", "'USD'"), '23503')
        self.execute(sql)
        self.rejected(sql, '23505')


import unittest
from pathlib import Path
from uuid import uuid4

from fastapi.testclient import TestClient
from sqlalchemy import text

from backend.app.api.replay import transaction
from backend.app.core.database import build_engine
from backend.app.main import app


def credentials(role):
    for row in Path("data/local-accounts.txt").read_text().splitlines():
        group, username, password = row.split()
        if role == group:
            return {"username": username, "password": password}
    raise ValueError(role)


class TestReplay(unittest.TestCase):
    def test_workflow(self):
        with build_engine().connect() as conn, conn.begin() as tx:

            def override():
                yield conn

            app.dependency_overrides[transaction] = override
            try:
                with TestClient(app, base_url="http://testserver/api/v1/") as client:
                    self.flow(client, conn)
            finally:
                app.dependency_overrides.pop(transaction)
                tx.rollback()

    def flow(self, c, conn):
        self.assertEqual(c.get("cases").status_code, 401)

        def login(role):
            self.assertEqual(c.post("session", json=credentials(role)).status_code, 200)

        login("OFFICER")
        case = c.get("cases/100992").json()
        self.assertEqual(case["proposed"], "183384.0000")
        self.assertEqual(case["detail"]["vs_keep"], [12, 75, 0])
        self.assertEqual(c.get("admin/health").status_code, 403)
        sk = conn.scalar(
            text("""SELECT sk_id_curr FROM replay_record r JOIN loan_case c ON r.case_id=c.id
            WHERE state='READY' AND action='REDUCE_90' AND detail->>'term' IS NOT NULL LIMIT 1""")
        )
        path = f"cases/{sk}"

        def send(action, status=200, **extra):
            record = c.get(path).json()
            headers = {
                "If-Match": str(record["revision"]),
                "Idempotency-Key": str(uuid4()),
            }
            body = {"reason": "integration test", "action": action, **extra}
            res = c.post(path + "/commands", json=body, headers=headers)
            self.assertEqual(res.status_code, status, res.text)
            if status == 200:
                self.assertEqual(
                    c.post(path + "/commands", json=body, headers=headers).json(),
                    res.json(),
                )
                self.assertEqual(
                    c.post(
                        path + "/commands",
                        json={**body, "reason": "conflict"},
                        headers=headers,
                    ).status_code,
                    409,
                )
                headers["Idempotency-Key"] = str(uuid4())
                self.assertEqual(
                    c.post(path + "/commands", json=body, headers=headers).status_code,
                    409,
                )

        send("draft")
        send("propose", amount=c.get(path).json()["proposed"])
        send("claim", 403)
        login("MANAGER")
        send("claim")
        send("approve")
        login("OFFICER")
        send("present")
        send("accept")
        self.assertEqual(c.get(path).json()["state"], "ACCEPTED")
        self.assertEqual(len(c.get(path).json()["history"]), 6)

    def test_new_application(self):
        with build_engine().connect() as conn, conn.begin() as tx:

            def override():
                yield conn

            app.dependency_overrides[transaction] = override
            try:
                with TestClient(app, base_url="http://testserver/api/v1/") as c:
                    c.post("session", json=credentials("OFFICER"))
                    self.assertEqual(
                        c.get("applications/catalog/999999").status_code, 404
                    )
                    self.assertEqual(
                        c.get("applications/catalog?q=100992").json(),
                        [{"id": 100992, "split": "test"}],
                    )
                    record = c.get("applications/catalog/100992").json()
                    self.assertIsNone(
                        c.get("applications/catalog/155054").json()["prediction"]
                    )
                    self.assertEqual(len(record["columns"]), 198)
                    self.assertNotIn("TARGET", record["columns"])
                    self.assertEqual(record["inputs"]["credit"], 203760)
                    self.assertAlmostEqual(
                        record["prediction"]["pd"], 0.4102472442, places=6
                    )
                    self.assertEqual(record["prediction"]["recommended"], 183384)
                    self.assertEqual(record["prediction"]["term"]["term_point"], 24)
                    payload = {
                        "reference": uuid4().hex,
                        "credit": 450000,
                        "income": 180000,
                        "payment": 22500,
                        "goods": 450000,
                    }
                    headers = {"Idempotency-Key": str(uuid4())}

                    def submit():
                        return c.post("applications", json=payload, headers=headers)

                    r = submit()
                    self.assertEqual(r.status_code, 201, r.text)
                    sk = r.json()["workflow_id"]
                    case = f"cases/{sk}"
                    self.assertEqual(
                        c.get("cases", params={"q": payload["reference"]}).json()[
                            "items"
                        ][0]["sk_id_curr"],
                        sk,
                    )

                    def act(op, amount=None, status=200):
                        before = c.get(case).json()
                        response = c.post(
                            case + "/commands",
                            json={"action": op, "amount": amount, "reason": "test"},
                            headers={
                                "Idempotency-Key": str(uuid4()),
                                "If-Match": str(before["revision"]),
                            },
                        )
                        self.assertEqual(response.status_code, status, response.text)

                    def role(name):
                        c.post("session", json=credentials(name))

                    act("propose", 400000)
                    act("approve", status=403)
                    role("MANAGER")
                    self.assertEqual(
                        c.get("reviews", params={"q": payload["reference"]}).json()[
                            "items"
                        ][0]["sk_id_curr"],
                        sk,
                    )
                    act("claim")
                    act("return")
                    role("OFFICER")
                    act("propose", 400000)
                    role("MANAGER")
                    act("claim")
                    act("approve", 500000, 422)
                    act("approve", 360000)
                    role("OFFICER")
                    act("present")
                    act("later")
                    act("accept")
                    act("refuse", status=403)
                    final = c.get(case + "/history").json()
                    self.assertEqual(final["state"], "ACCEPTED")
                    self.assertEqual(final["response"], "ACCEPTED")
                    self.assertEqual(float(final["payment"]), 18000)
                    prediction = r.json()["prediction"]
                    self.assertAlmostEqual(prediction["pd"], 0.11607699, places=6)
                    self.assertGreater(prediction["term"]["term_point"], 0)
                    self.assertEqual(prediction["total"], 198)
                    self.assertEqual(prediction["scenarios"], 87)
                    self.assertEqual(submit().json(), r.json())
                    self.assertIn(
                        r.json()["reference"],
                        [a["reference"] for a in c.get("applications").json()],
                    )
                    payload.update(history_id=100992, reference=uuid4().hex)
                    headers["Idempotency-Key"] = str(uuid4())
                    response = submit()
                    self.assertEqual(response.status_code, 201, response.text)
                    self.assertIn(
                        response.json()["prediction"]["history_source"],
                        ["RAW_NB01", "NB01_SNAPSHOT"],
                    )
                    self.assertTrue(response.json()["prediction"]["history_groups"])
                    payload.update(
                        history_id=None,
                        history={
                            k: []
                            for k in c.get("applications/schema").json()["sources"]
                        },
                        reference=uuid4().hex,
                    )
                    headers["Idempotency-Key"] = str(uuid4())
                    raw = submit()
                    self.assertEqual(raw.status_code, 201, raw.text)
                    self.assertNotIn("history", raw.json()["inputs"])
                    self.assertEqual(
                        raw.json()["prediction"]["history_source"], "RAW_CUSTOMER"
                    )
                    payload.update(income=1, history=None, reference=uuid4().hex)
                    self.assertEqual(submit().status_code, 409)
                    headers["Idempotency-Key"] = str(uuid4())
                    self.assertEqual(submit().json()["prediction"]["action"], "REVIEW")
                    c.post("session", json=credentials("MANAGER"))
                    self.assertEqual(submit().status_code, 403)
            finally:
                app.dependency_overrides.pop(transaction)
                tx.rollback()

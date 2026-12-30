import os
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.app.core.database import database_url
from backend.app.main import app


def credentials(role):
    for row in Path("data/local-accounts.txt").read_text().splitlines():
        group, username, password = row.split()
        if role == group:
            return {"username": username, "password": password}
    raise ValueError(role)


class CloudLoginTest(unittest.TestCase):
    def test_role_login(self):
        config = {
            "LENDING_CLOUD": "1",
            "DATABASE_URL": database_url().render_as_string(hide_password=False),
        }
        with (
            patch.dict(os.environ, config),
            TestClient(app, base_url="https://testserver/api/v1/") as client,
        ):
            self.assertEqual(
                client.post("session", json={"role": "OFFICER"}).status_code, 422
            )
            self.assertEqual(
                client.post(
                    "session", json=dict(credentials("OFFICER"), portal="quan-ly")
                ).status_code,
                401,
            )
            self.assertEqual(client.get("portfolio").status_code, 401)
            res = client.post("session", json=credentials("OFFICER"))
            self.assertEqual(res.status_code, 200)
            self.assertIn("Secure", res.headers["set-cookie"])
            self.assertIn("HttpOnly", res.headers["set-cookie"])
            self.assertEqual(client.get("me").json()["role"], "OFFICER")
            self.assertEqual(client.get("admin/health").status_code, 403)
            client.delete("session")
            self.assertEqual(client.get("me").status_code, 401)

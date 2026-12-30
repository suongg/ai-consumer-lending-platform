import hashlib
import os
import secrets
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.app.core.database import database_url
from backend.app.main import app


class CloudLoginTest(unittest.TestCase):
    def test_role_login(self):
        key = secrets.token_urlsafe(32)
        config = {
            "LENDING_CLOUD": "1",
            "DATABASE_URL": database_url().render_as_string(hide_password=False),
            "LENDING_OFFICER_SHA256": hashlib.sha256(key.encode()).hexdigest(),
        }
        with (
            patch.dict(os.environ, config),
            TestClient(app, base_url="https://testserver/api/v1/") as client,
        ):
            self.assertEqual(
                client.post("session", json={"role": "OFFICER"}).status_code, 403
            )
            self.assertEqual(
                client.post(
                    "session", json={"role": "MANAGER", "access_key": key}
                ).status_code,
                403,
            )
            self.assertEqual(client.get("portfolio").status_code, 401)
            res = client.post("session", json={"role": "OFFICER", "access_key": key})
            self.assertEqual(res.status_code, 200)
            self.assertIn("Secure", res.headers["set-cookie"])
            self.assertIn("HttpOnly", res.headers["set-cookie"])
            self.assertEqual(client.get("me").json()["role"], "OFFICER")
            self.assertEqual(client.get("admin/health").status_code, 403)
            client.delete("session")
            self.assertEqual(client.get("me").status_code, 401)

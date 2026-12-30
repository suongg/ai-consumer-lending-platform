import secrets
import unittest
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient

from backend.accounts import DDL
from backend.app.api.replay import transaction
from backend.app.core.database import build_engine
from backend.app.main import app


def exercise(db, filename):
    db.connection.driver_connection.execute(DDL)

    def override():
        with db.begin_nested():
            yield db

    app.dependency_overrides[transaction] = override
    try:
        with (
            TestClient(app, base_url="https://testserver/api/v1/") as admin,
            TestClient(app, base_url="https://testserver/api/v1/") as user,
        ):
            _, name, pwd = next(
                row.split()
                for row in Path(filename).read_text().splitlines()
                if row.startswith("ADMIN ")
            )
            assert (
                admin.post(
                    "session", json={"username": name, "password": pwd}
                ).status_code
                == 200
            )
            info = admin.get("staff").json()
            own = next(x for x in info["items"] if x["id"] == info["self"])
            assert (
                admin.patch(
                    "staff/" + own["id"],
                    json={
                        "role": "ADMIN",
                        "active": False,
                        "revision": own["revision"],
                    },
                ).status_code
                == 409
            )
            name = "check" + secrets.token_hex(6)
            auth = {"username": name, "password": secrets.token_urlsafe(18)}
            email = name + "@gmail.com"
            new = {
                **auth,
                "display_name": "Account test",
                "email": email,
                "role": "OFFICER",
            }
            assert admin.post("staff", json=new).status_code == 201
            assert admin.post("staff", json=new).status_code == 409
            staff = next(
                x for x in admin.get("staff").json()["items"] if x["username"] == name
            )
            route = "staff/" + staff["id"]
            assert user.post("session", json=auth).status_code == 200
            assert user.get("staff").status_code == 403
            assert user.post("staff", json=new).status_code == 403
            edit = {"role": "MANAGER", "active": True, "revision": 1, "email": email}
            assert admin.patch(route, json=edit).status_code == 200
            assert user.get("me").status_code == 401
            assert user.post("session", json=auth).json()["role"] == "MANAGER"
            assert (
                admin.patch(
                    route, json={**edit, "revision": 2, "active": False}
                ).status_code
                == 200
            )
            assert user.get("me").status_code == 401
            assert user.post("session", json=auth).status_code == 401
            assert admin.patch(route, json={**edit, "revision": 3}).status_code == 200
            assert (
                admin.put(
                    "settings/google",
                    json={"client_id": "123-test.apps.googleusercontent.com"},
                ).status_code
                == 200
            )
            config = user.get("google/config").json()
            token = {"credential": "stub", "portal": "quan-ly"}
            claims = {
                "nonce": config["nonce"],
                "email": email,
                "email_verified": True,
                "sub": name,
            }
            with patch("backend.app.api.identity.verify_oauth2_token") as verify:
                for bad in [
                    {"email_verified": False},
                    {"nonce": "invalid"},
                    {"email": "nobody@example.org"},
                ]:
                    verify.return_value = {**claims, **bad}
                    assert user.post("google/session", json=token).status_code == 401
                verify.return_value = claims
                assert user.post("google/session", json=token).status_code == 200
                assert user.get("me").json()["role"] == "MANAGER"
                assert user.post("google/session", json=token).status_code == 401
    finally:
        app.dependency_overrides.pop(transaction)


class IdentityTests(unittest.TestCase):
    def test_accounts(self):
        with build_engine().connect() as db, db.begin() as tx:
            exercise(db, "data/local-accounts.txt")
            tx.rollback()

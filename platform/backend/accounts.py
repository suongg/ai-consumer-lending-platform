"""Provision one private account per initial staff member. Run from platform/."""

import hashlib
import secrets
from pathlib import Path
from threading import Lock
from time import monotonic

from fastapi import HTTPException

PORTALS = {
    "OFFICER": "nhan-vien",
    "MANAGER": "quan-ly",
    "EXECUTIVE": "lanh-dao",
    "ADMIN": "quan-tri",
}
DDL = """CREATE TABLE IF NOT EXISTS staff_login (
 staff_id uuid PRIMARY KEY REFERENCES staff(id),
 username text UNIQUE NOT NULL,
 salt bytea NOT NULL, password_hash bytea NOT NULL
)"""


def digest(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 600000)


def provision(conn, filename):
    path = Path(filename)
    if not path.exists():
        with path.open("x", encoding="utf8") as f:
            for role in PORTALS:
                f.write(
                    f"{role} user_{secrets.token_hex(4)} {secrets.token_urlsafe(18)}\n"
                )
    conn.execute(DDL)
    for line in path.read_text("utf8").splitlines():
        role, username, password = line.split()
        salt = secrets.token_bytes(16)
        row = conn.execute(
            """INSERT INTO staff_login(staff_id,username,salt,password_hash)
          SELECT id,%s,%s,%s FROM staff WHERE subject=%s
          ON CONFLICT (staff_id) DO NOTHING RETURNING username""",
            (username, salt, digest(password, salt), "replay:" + role),
        ).fetchone()
        if not row:
            saved = conn.execute(
                """SELECT username,salt,password_hash FROM staff_login
             JOIN staff ON staff.id=staff_id WHERE subject=%s""",
                ("replay:" + role,),
            ).fetchone()
            if (
                not saved
                or saved[0] != username
                or digest(password, saved[1]) != saved[2]
            ):
                raise RuntimeError("Check staff provisioning for " + role)


if __name__ == "__main__":
    from backend.app.core.database import build_engine

    with build_engine().begin() as db:
        provision(db.connection.driver_connection, "data/local-accounts.txt")


_attempts = {}
_lock = Lock()


def throttle(username, host):
    now = monotonic()
    with _lock:
        for key in list(_attempts):
            if _attempts[key][0] <= now:
                del _attempts[key]
        for key, limit in ((("user", username), 12), (("ip", host), 90)):
            deadline, count = _attempts.get(key, (now + 60, 0))
            if count >= limit or len(_attempts) > 4096:
                raise HTTPException(429, "Vui lòng thử lại sau một phút.")
            _attempts[key] = (deadline, count + 1)

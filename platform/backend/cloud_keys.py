"""Generate random per-role keys locally and write only their digests to the service config."""

import hashlib
import os
import secrets

from .cloud import ROLES, ROOT


def generate():
    directory = ROOT / "data"
    directory.mkdir(exist_ok=True)
    keys = directory / "cloud-roles.txt"
    if not keys.exists():
        with keys.open("x", encoding="utf8") as f:
            for role in ROLES:
                print(role, secrets.token_urlsafe(32), file=f)
    values = dict(line.split() for line in keys.read_text(encoding="utf8").splitlines())
    if (
        set(values) != set(ROLES)
        or len(set(values.values())) != len(ROLES)
        or min(map(len, values.values())) < 40
    ):
        raise ValueError("Invalid role keys")
    with (directory / "lending.env").open("w", encoding="utf8") as env:
        backup = directory / "cloud-backup.dump"
        if backup.is_file():
            with backup.open("rb") as f:
                print(
                    "LENDING_BACKUP_SHA256="
                    + hashlib.file_digest(f, "sha256").hexdigest(),
                    file=env,
                )
        print("DATABASE_URL=" + os.environ["CLOUD_INTERNAL_URL"], file=env)
        for role, value in values.items():
            print(
                "LENDING_"
                + role
                + "_SHA256="
                + hashlib.sha256(value.encode()).hexdigest(),
                file=env,
            )


if __name__ == "__main__":
    generate()

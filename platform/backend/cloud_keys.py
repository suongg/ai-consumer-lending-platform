"""Create the private Render configuration without role credentials."""

import hashlib
import os

from .cloud import ROOT


def generate():
    directory = ROOT / "data"
    directory.mkdir(exist_ok=True)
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


if __name__ == "__main__":
    generate()

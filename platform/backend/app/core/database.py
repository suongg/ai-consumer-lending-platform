import os
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import URL, create_engine, make_url
from sqlalchemy.engine import Engine
from sqlalchemy.orm import DeclarativeBase

load_dotenv(Path(__file__).resolve().parents[3] / ".env", interpolate=False)


class Base(DeclarativeBase):
    """Shared metadata for the modular monolith."""


def database_url() -> URL:
    if os.getenv("DATABASE_URL"):
        uri = make_url(os.environ["DATABASE_URL"])
        if uri.get_backend_name() not in {"postgresql", "postgres"}:
            raise ValueError("PostgreSQL required")
        return uri.set(drivername="postgresql+psycopg")
    if os.getenv("LENDING_CLOUD") == "1" or os.getenv("RENDER"):
        raise RuntimeError("Cloud database not configured")
    return URL.create(
        "postgresql+psycopg",
        username=os.environ["POSTGRES_USER"],
        password=os.environ["POSTGRES_PASSWORD"],
        host=os.getenv("POSTGRES_HOST", "127.0.0.1"),
        port=int(os.getenv("POSTGRES_PORT", "5433")),
        database=os.environ["POSTGRES_DB"],
    )


@lru_cache(maxsize=1)
def build_engine() -> Engine:
    return create_engine(
        database_url(),
        pool_pre_ping=True,
        pool_size=3,
        max_overflow=2,
        hide_parameters=True,
        connect_args={"connect_timeout": 10},
    )

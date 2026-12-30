from fastapi import APIRouter, HTTPException
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from ..core.database import build_engine

router = APIRouter(prefix="/api/v1")


@router.get("/health", tags=["system"])
def health() -> dict[str, str]:
    """Process liveness only. Does not probe PostgreSQL or the model."""
    return {"status": "ok"}


@router.get("/ready", tags=["system"])
def ready() -> dict[str, str]:
    """Check connectivity and the initial application schema."""
    try:
        with build_engine().connect() as db:
            version = db.scalar(text("SELECT version_num FROM alembic_version"))
            db.execute(text("SELECT sk_id_curr FROM replay_record LIMIT 0"))
    except (SQLAlchemyError, KeyError, ValueError):
        raise HTTPException(503, "Database unavailable") from None
    if version != "0004_workflow":
        raise HTTPException(503, "Database migrations pending")
    return {"status": "ready", "migration": version}

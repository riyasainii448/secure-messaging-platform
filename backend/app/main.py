"""FastAPI entry point and foundation readiness check."""

from typing import Annotated

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.auth import router as auth_router
from app.api.directory import router as directory_router
from app.api.extras import router as extras_router
from app.api.groups import router as groups_router
from app.api.messaging import router as messaging_router
from app.api.realtime import router as realtime_router
from app.core.config import get_settings
from app.db.session import get_db_session

SCHEMA_REVISION = "0001"

app = FastAPI(title="Secure Messaging Platform", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=get_settings().allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Content-Type", "X-CSRF-Token"],
)

app.include_router(auth_router)
app.include_router(directory_router)
app.include_router(messaging_router)
app.include_router(groups_router)
app.include_router(extras_router)
app.include_router(realtime_router)


@app.get("/health")
async def health(session: Annotated[AsyncSession, Depends(get_db_session)]) -> dict[str, str]:
    """Readiness: the configured database must be reachable and migrated."""
    try:
        revision = (
            await session.execute(text("SELECT version_num FROM alembic_version"))
        ).scalar_one_or_none()
        if revision != SCHEMA_REVISION:
            raise HTTPException(status_code=503, detail="Database schema not ready")
        await session.execute(text("SELECT id FROM users LIMIT 1"))
    except SQLAlchemyError:
        raise HTTPException(status_code=503, detail="Database unavailable") from None
    return {"status": "ok", "database": "ready", "schema_revision": revision}

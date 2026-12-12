"""SQLite engine and request-scoped asynchronous sessions."""

from collections.abc import AsyncIterator
from functools import lru_cache
from pathlib import Path

from sqlalchemy import event, make_url
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from app.core.config import BACKEND_DIR, get_settings

BUSY_TIMEOUT_MS = 5000


def create_db_engine(database_url: str) -> AsyncEngine:
    url = make_url(database_url)
    if url.drivername != "sqlite+aiosqlite":
        raise ValueError("This project requires the sqlite+aiosqlite driver.")
    if url.database and url.database != ":memory:":
        path = Path(url.database)
        if not path.is_absolute():
            path = BACKEND_DIR / path
        url = url.set(database=str(path.resolve()))

    engine = create_async_engine(url)

    @event.listens_for(engine.sync_engine, "connect")
    def configure_sqlite(dbapi_connection, _connection_record) -> None:
        cursor = dbapi_connection.cursor()
        try:
            cursor.execute(f"PRAGMA busy_timeout = {BUSY_TIMEOUT_MS}")
            cursor.execute("PRAGMA foreign_keys = ON")
            if url.database and url.database != ":memory:":
                cursor.execute("PRAGMA journal_mode = WAL")
        finally:
            cursor.close()

    return engine


@lru_cache
def get_engine() -> AsyncEngine:
    """Create the engine lazily; importing modules must not create a database."""
    return create_db_engine(get_settings().database_url)


@lru_cache
def get_session_factory() -> async_sessionmaker[AsyncSession]:
    return async_sessionmaker(get_engine(), expire_on_commit=False)


async def get_db_session() -> AsyncIterator[AsyncSession]:
    """Provide a session; calling services own their commit/rollback boundaries."""
    async with get_session_factory()() as session:
        yield session

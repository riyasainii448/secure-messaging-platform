"""Migrate SQLite before starting and populate fictional data only on an empty database."""

import asyncio
import os
from pathlib import Path

from alembic.config import Config
from sqlalchemy import func, select

from alembic import command
from app.core.config import BACKEND_DIR, get_settings
from app.db.session import get_engine, get_session_factory
from app.models import User
from app.services.demo_seed import seed_demo


def migrate():
    config = Config(str(BACKEND_DIR / "alembic.ini"))
    config.set_main_option("sqlalchemy.url", get_settings().database_url)
    command.upgrade(config, "head")


async def seed_if_empty():
    try:
        async with get_session_factory()() as db:
            empty = await db.scalar(select(func.count()).select_from(User)) == 0
            await db.rollback()  # End the read transaction before seed_demo opens its own.
            if empty:
                await seed_demo(db)
    finally:
        await get_engine().dispose()


def main():
    os.chdir(Path(BACKEND_DIR))
    migrate()
    if os.getenv("SEED_DEMO", "0") == "1":
        asyncio.run(seed_if_empty())


if __name__ == "__main__":
    main()

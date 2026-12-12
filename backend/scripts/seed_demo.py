"""Seed a migrated development/demo database; never reset or delete application data."""

import argparse
import asyncio
import json
from dataclasses import asdict

from sqlalchemy.ext.asyncio import async_sessionmaker

from app.core.config import get_settings
from app.db.session import create_db_engine
from app.services.demo_seed import SeedConflict, seed_demo


async def seed(allow_demo_deployment: bool) -> int:
    settings = get_settings()
    if settings.app_env.lower() not in {"development", "test"} and not allow_demo_deployment:
        print("Refusing to seed a non-development database without --allow-demo-deployment.")
        return 2
    engine = create_db_engine(settings.database_url)
    try:
        async with async_sessionmaker(engine, expire_on_commit=False)() as db:
            result = await seed_demo(db)
        print(json.dumps(asdict(result), indent=2))
        print(
            "Fictional demo data created."
            if result.created
            else "Already seeded; no records changed."
        )
        return 0
    except SeedConflict as exc:
        print(str(exc))
        return 2
    finally:
        await engine.dispose()


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--allow-demo-deployment",
        action="store_true",
        help="Explicitly allow fictional seed data in a hosted demonstration only.",
    )
    args = parser.parse_args()
    raise SystemExit(asyncio.run(seed(args.allow_demo_deployment)))


if __name__ == "__main__":
    main()

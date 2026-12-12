"""Readiness and cross-origin integration tests against isolated SQLite databases."""

from pathlib import Path

import pytest
from alembic.config import Config
from httpx import ASGITransport, AsyncClient
from sqlalchemy import text
from sqlalchemy.ext.asyncio import async_sessionmaker

from alembic import command
from app.db.session import create_db_engine, get_db_session
from app.main import app

BACKEND = Path(__file__).resolve().parents[1]


@pytest.fixture
def migrated(tmp_path):
    url = f"sqlite+aiosqlite:///{(tmp_path / 'ready.sqlite3').as_posix()}"
    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.set_main_option("sqlalchemy.url", url)
    command.upgrade(cfg, "head")
    return url


@pytest.fixture
async def api(migrated):
    engine = create_db_engine(migrated)
    factory = async_sessionmaker(engine)

    async def override():
        async with factory() as session:
            yield session

    app.dependency_overrides[get_db_session] = override
    try:
        async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
            yield client, engine
    finally:
        app.dependency_overrides.pop(get_db_session, None)
        await engine.dispose()


async def test_health_ready(api):
    client, _ = api
    response = await client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "database": "ready", "schema_revision": "0001"}


async def test_health_schema_mismatch(api):
    client, engine = api
    async with engine.begin() as connection:
        await connection.execute(text("UPDATE alembic_version SET version_num = 'unexpected'"))
    response = await client.get("/health")
    assert response.status_code == 503
    assert response.json() == {"detail": "Database schema not ready"}


async def test_health_missing_schema(api):
    client, engine = api
    async with engine.begin() as connection:
        await connection.execute(text("DROP TABLE alembic_version"))
    response = await client.get("/health")
    assert response.status_code == 503
    assert response.json() == {"detail": "Database unavailable"}


async def test_health_cors_allowed(api):
    client, _ = api
    response = await client.get("/health", headers={"Origin": "http://localhost:3000"})
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"


async def test_health_cors_disallowed(api):
    client, _ = api
    response = await client.get("/health", headers={"Origin": "https://untrusted.example"})
    assert response.status_code == 200
    assert "access-control-allow-origin" not in response.headers


async def test_health_cors_preflight(api):
    client, _ = api
    response = await client.options(
        "/health",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"

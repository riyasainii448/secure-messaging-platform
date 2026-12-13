"""Authentication and session tests against isolated migrated databases."""

import asyncio
from pathlib import Path

import pytest
from alembic.config import Config
from httpx import ASGITransport, AsyncClient
from sqlalchemy import func, select, update
from sqlalchemy.ext.asyncio import async_sessionmaker

from alembic import command
from app.core.config import Settings, get_settings
from app.core.rate_limit import AuthRateLimiter, get_auth_limiter
from app.db.session import create_db_engine, get_db_session
from app.main import app
from app.models import User, UserSession
from app.services.auth_service import SESSION_COOKIE, authenticate, hash_token

BACKEND = Path(__file__).resolve().parents[1]
ORIGIN = "http://localhost:3000"
OTP = "123456"


@pytest.fixture
def db_url(tmp_path):
    url = f"sqlite+aiosqlite:///{(tmp_path / 'auth.sqlite3').as_posix()}"
    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.set_main_option("sqlalchemy.url", url)
    command.upgrade(cfg, "head")
    return url


@pytest.fixture
async def auth_api(db_url):
    engine = create_db_engine(db_url)
    factory = async_sessionmaker(engine, expire_on_commit=False)
    settings = Settings(
        _env_file=None,
        app_env="test",
        demo_otp=OTP,
        allowed_origins=[ORIGIN],
        session_ttl_seconds=60,
    )
    limiter = AuthRateLimiter()

    async def override():
        async with factory() as session:
            yield session

    app.dependency_overrides[get_db_session] = override
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_auth_limiter] = lambda: limiter
    try:
        async with AsyncClient(
            transport=ASGITransport(app=app), base_url="http://test", headers={"Origin": ORIGIN}
        ) as client:
            yield client, factory, settings, limiter
    finally:
        for key in (get_db_session, get_settings, get_auth_limiter):
            app.dependency_overrides.pop(key, None)
        await engine.dispose()


async def register(client, **kwargs):
    payload = {"username": "alice", "display_name": "Alice", "otp": OTP}
    payload.update(kwargs)
    return await client.post("/api/auth/register", json=payload)


async def login(client, **kwargs):
    payload = {"username": "alice", "otp": OTP}
    payload.update(kwargs)
    return await client.post("/api/auth/login", json=payload)


async def independent_client():
    return AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test", headers={"Origin": ORIGIN}
    )


async def test_register_session_and_normalization(auth_api):
    client, factory, _, _ = auth_api
    response = await register(
        client,
        username="  Alice_1 ",
        display_name=" Alice ",
        phone_number="+91 00000-00001",
        avatar_url="/avatars/avatar-1.svg",
    )
    assert response.status_code == 201, response.text
    profile = response.json()
    assert profile["username"] == "alice_1"
    assert profile["phone_number"] == "+910000000001"
    assert profile["display_name"] == "Alice"
    assert profile["avatar_url"] == "/avatars/avatar-1.svg"
    cookie = response.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=lax" in cookie and "max-age=60" in cookie
    assert "path=/" in cookie and "domain=" not in cookie and "secure" not in cookie
    assert response.headers["cache-control"] == "no-store"
    token = client.cookies.get(SESSION_COOKIE)
    assert token and len(token) == 43 and token not in response.text
    async with factory() as db:
        row = await db.scalar(select(UserSession))
        assert row is not None and row.token_hash == hash_token(token) != token
        assert row.expires_at - row.created_at == 60_000
        assert row.revoked_at is None
    me = await client.get("/api/auth/me")
    assert me.status_code == 200 and me.json() == profile
    assert me.headers["cache-control"] == "no-store"


async def test_phone_only_registration_and_login(auth_api):
    client, _, _, _ = auth_api
    created = await register(client, username=None, phone_number="+1 (202) 555-0101")
    assert created.status_code == 201, created.text
    assert created.json()["username"] is None
    assert (await client.post("/api/auth/logout")).status_code == 204
    response = await login(client, username=None, phone_number="+12025550101")
    assert response.status_code == 200 and response.json()["id"] == created.json()["id"]


async def test_login_through_either_registered_identifier(auth_api):
    client, _, _, _ = auth_api
    created = await register(client, phone_number="+12025550102")
    assert created.status_code == 201
    for identity in ({"username": "ALICE"}, {"username": None, "phone_number": "+12025550102"}):
        response = await login(client, **identity)
        assert response.status_code == 200 and response.json()["id"] == created.json()["id"]


@pytest.mark.parametrize(
    "kwargs",
    [
        {"username": None, "phone_number": None},
        {"username": "ab"},
        {"username": "a b"},
        {"username": "élodie"},
        {"username": "alice", "phone_number": "not-a-phone"},
        {"username": None, "phone_number": "2025550101"},
        {"display_name": "   "},
        {"display_name": "a\nb"},
        {"display_name": "x" * 101},
        {"otp": "12345"},
        {"otp": "abcdef"},
        {"avatar_url": "https://example.com/a.png"},
        {"avatar_url": "//other.example/avatar.png"},
        {"avatar_url": "/avatars/../private.png"},
        {"admin": True},
    ],
)
async def test_invalid_registration(auth_api, kwargs):
    client, factory, _, _ = auth_api
    response = await register(client, **kwargs)
    assert response.status_code == 422, response.text
    async with factory() as db:
        assert await db.scalar(select(func.count()).select_from(User)) == 0
        assert await db.scalar(select(func.count()).select_from(UserSession)) == 0


async def test_invalid_otp_does_not_create_account(auth_api):
    client, factory, _, _ = auth_api
    response = await register(client, otp="000000")
    assert response.status_code == 401 and SESSION_COOKIE not in client.cookies
    async with factory() as db:
        assert await db.scalar(select(func.count()).select_from(User)) == 0


@pytest.mark.parametrize(
    "kwargs",
    [
        {"username": None},
        {"phone_number": "+12025550101"},
        {"otp": "123"},
        {"username": "a"},
    ],
)
async def test_invalid_login_shape(auth_api, kwargs):
    client, _, _, _ = auth_api
    assert (await login(client, **kwargs)).status_code == 422


async def test_login_unknown_or_wrong_otp_same_error(auth_api):
    client, factory, _, _ = auth_api
    unknown = await login(client, username="unknown")
    assert (await register(client)).status_code == 201
    good_token = client.cookies.get(SESSION_COOKIE)
    wrong = await login(client, otp="000000")
    assert unknown.status_code == wrong.status_code == 401
    assert unknown.json() == wrong.json() == {"detail": "Invalid demo credentials"}
    assert client.cookies.get(SESSION_COOKIE) == good_token
    async with factory() as db:
        assert await db.scalar(select(func.count()).select_from(UserSession)) == 1


async def test_duplicate_registration_atomic(auth_api):
    client, factory, _, _ = auth_api
    assert (await register(client, phone_number="+12025550103")).status_code == 201
    original = client.cookies.get(SESSION_COOKIE)
    duplicate_name = await register(client, username=" ALICE ", phone_number="+12025550104")
    duplicate_phone = await register(client, username="other", phone_number="+12025550103")
    assert duplicate_name.status_code == duplicate_phone.status_code == 409
    assert client.cookies.get(SESSION_COOKIE) == original
    assert (await client.get("/api/auth/me")).status_code == 200
    async with factory() as db:
        assert await db.scalar(select(func.count()).select_from(User)) == 1
        assert await db.scalar(select(func.count()).select_from(UserSession)) == 1


async def test_concurrent_duplicate_registration(auth_api):
    _, factory, _, _ = auth_api
    async with await independent_client() as first, await independent_client() as second:
        results = await asyncio.gather(register(first), register(second))
    assert sorted(r.status_code for r in results) == [201, 409]
    async with factory() as db:
        assert await db.scalar(select(func.count()).select_from(User)) == 1
        assert await db.scalar(select(func.count()).select_from(UserSession)) == 1


async def test_session_rotated_on_login(auth_api):
    client, factory, _, _ = auth_api
    assert (await register(client)).status_code == 201
    old = client.cookies.get(SESSION_COOKIE)
    assert (await login(client)).status_code == 200
    new = client.cookies.get(SESSION_COOKIE)
    assert new and new != old
    async with await independent_client() as other:
        assert (
            await other.get("/api/auth/me", headers={"Cookie": f"{SESSION_COOKIE}={old}"})
        ).status_code == 401
    async with factory() as db:
        original = await db.scalar(
            select(UserSession).where(UserSession.token_hash == hash_token(old))
        )
        assert original is not None and original.revoked_at is not None
    assert (await client.get("/api/auth/me")).status_code == 200


async def test_independent_session_logout(auth_api):
    first, factory, _, _ = auth_api
    assert (await register(first)).status_code == 201
    token = first.cookies.get(SESSION_COOKIE)
    async with await independent_client() as second:
        assert (await login(second)).status_code == 200
        assert second.cookies.get(SESSION_COOKIE) != token
        logout = await first.post("/api/auth/logout")
        assert logout.status_code == 204 and logout.content == b""
        assert "max-age=0" in logout.headers["set-cookie"].lower()
        assert (await first.get("/api/auth/me")).status_code == 401
        assert (await second.get("/api/auth/me")).status_code == 200
        assert (
            await first.get("/api/auth/me", headers={"Cookie": f"{SESSION_COOKIE}={token}"})
        ).status_code == 401
    async with factory() as db:
        row = await db.scalar(
            select(UserSession).where(UserSession.token_hash == hash_token(token))
        )
        assert row is not None and row.revoked_at is not None


async def test_logout_without_cookie_is_idempotent(auth_api):
    client, _, _, _ = auth_api
    assert (await client.post("/api/auth/logout")).status_code == 204
    assert (await client.post("/api/auth/logout")).status_code == 204


@pytest.mark.parametrize("secret", [None, "invalid", "A" * 43])
async def test_missing_invalid_unknown_session(auth_api, secret):
    client, _, _, _ = auth_api
    headers = {} if secret is None else {"Cookie": f"{SESSION_COOKIE}={secret}"}
    response = await client.get("/api/auth/me", headers=headers)
    assert response.status_code == 401 and response.json() == {"detail": "Authentication required"}


async def test_session_expiry_enforced_server_side(auth_api):
    client, factory, _, _ = auth_api
    assert (await register(client)).status_code == 201
    async with factory.begin() as db:
        await db.execute(update(UserSession).values(created_at=1, expires_at=2))
    assert (await client.get("/api/auth/me")).status_code == 401


async def test_session_survives_database_reopen(auth_api, db_url):
    client, _, _, _ = auth_api
    assert (await register(client)).status_code == 201
    token = client.cookies.get(SESSION_COOKIE)
    reopened = create_db_engine(db_url)
    try:
        async with async_sessionmaker(reopened)() as db:
            context = await authenticate(db, token)
            assert context is not None and context.user.username == "alice"
    finally:
        await reopened.dispose()


async def test_untrusted_origin_rejected_for_registration(auth_api):
    client, factory, _, _ = auth_api
    response = await client.post(
        "/api/auth/register",
        json={"username": "alice", "display_name": "Alice", "otp": OTP},
        headers={"Origin": "https://untrusted.example"},
    )
    assert response.status_code == 403
    async with factory() as db:
        assert await db.scalar(select(func.count()).select_from(User)) == 0


@pytest.mark.parametrize("origin", ["https://untrusted.example", "null", None])
async def test_cookie_write_requires_trusted_origin(auth_api, origin):
    client, _, _, _ = auth_api
    assert (await register(client)).status_code == 201
    if origin is None:
        client.headers.pop("Origin")
    else:
        client.headers["Origin"] = origin
    assert (await client.post("/api/auth/logout")).status_code == 403
    assert (await login(client)).status_code == 403
    assert (await client.get("/api/auth/me")).status_code == 200


async def test_cli_and_same_origin_supported(auth_api):
    client, _, _, _ = auth_api
    client.headers.pop("Origin")
    assert (await register(client)).status_code == 201
    assert (
        await client.post("/api/auth/logout", headers={"Origin": "http://test"})
    ).status_code == 204


async def test_secure_cookie_when_deployed(auth_api):
    _, _, settings, _ = auth_api
    settings.app_env = "production"
    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="https://test",
        headers={"Origin": "https://test"},
    ) as client:
        response = await register(client)
        cookie = response.headers["set-cookie"].lower()
        assert response.status_code == 201 and "; secure" in cookie and "httponly" in cookie
        assert (await client.get("/api/auth/me")).status_code == 200
        logout = await client.post("/api/auth/logout")
        assert "; secure" in logout.headers["set-cookie"].lower()


async def test_rate_limit(auth_api):
    client, _, _, limiter = auth_api
    limiter.limit = 3
    for _ in range(3):
        assert (await login(client, otp="000000")).status_code == 401
    blocked = await login(client, otp="000000")
    assert blocked.status_code == 429 and blocked.headers["retry-after"] == "60"


def test_rate_limiter_bounded_and_expires(monkeypatch):
    from app.core import rate_limit

    now = [100.0]
    monkeypatch.setattr(rate_limit, "monotonic", lambda: now[0])
    limiter = AuthRateLimiter(limit=1, window_seconds=10, max_clients=2)
    assert limiter.allow("a")
    assert not limiter.allow("a")
    assert limiter.allow("b")
    assert not limiter.allow("c")
    now[0] += 11
    assert limiter.allow("c")
    assert limiter.allow("a")


@pytest.mark.parametrize("origin", ["http://localhost:3001", "http://127.0.0.1:3000"])
async def test_local_fallback_registration_preflight_and_login(auth_api, origin):
    client, _, settings, _ = auth_api
    settings.app_env = "development"
    client.headers["Origin"] = origin
    preflight = await client.options(
        "/api/auth/register",
        headers={
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type",
        },
    )
    assert preflight.status_code == 200, preflight.text
    assert preflight.headers["access-control-allow-origin"] == origin
    created = await register(client, phone_number="+12025550110")
    assert created.status_code == 201, created.text
    assert created.headers["access-control-allow-origin"] == origin
    assert (await client.get("/api/auth/me")).status_code == 200
    assert (await client.post("/api/auth/logout")).status_code == 204
    assert (await login(client, username=None, phone_number="+12025550110")).status_code == 200


def test_local_origin_fallback_does_not_apply_in_production_or_custom_config():
    default = ["http://localhost:3000"]
    for env in ("test", "production"):
        assert Settings(_env_file=None, app_env=env, allowed_origins=default).browser_origins == default
    custom = ["https://example.test"]
    assert Settings(_env_file=None, app_env="development", allowed_origins=custom).browser_origins == custom
    dev = Settings(_env_file=None, app_env="development", allowed_origins=default)
    assert "https://untrusted.example" not in dev.browser_origins
    assert "http://localhost:4000" not in dev.browser_origins

"""Authenticated directory and direct-chat regression tests on migrated SQLite."""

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
from app.models import Conversation, ConversationMember, User
from app.services.demo_seed import seed_demo

ORIGIN = "http://localhost:3000"
BACKEND = Path(__file__).resolve().parents[1]


@pytest.fixture
def migrated(tmp_path):
    url = f"sqlite+aiosqlite:///{(tmp_path / 'directory.sqlite3').as_posix()}"
    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.set_main_option("sqlalchemy.url", url)
    command.upgrade(cfg, "head")
    return url


@pytest.fixture
async def directory(migrated):
    engine = create_db_engine(migrated)
    factory = async_sessionmaker(engine, expire_on_commit=False)
    async with factory() as db:
        await seed_demo(db)
    settings = Settings(_env_file=None, app_env="test", demo_otp="123456", allowed_origins=[ORIGIN])
    limiter = AuthRateLimiter()

    async def override():
        async with factory() as session:
            yield session

    app.dependency_overrides[get_db_session] = override
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_auth_limiter] = lambda: limiter
    async with factory() as db:
        users = {u.username: u.id for u in (await db.scalars(select(User))).all()}
    try:
        yield factory, users
    finally:
        for key in (get_db_session, get_settings, get_auth_limiter):
            app.dependency_overrides.pop(key, None)
        await engine.dispose()


def client():
    return AsyncClient(
        transport=ASGITransport(app=app), base_url="http://test", headers={"Origin": ORIGIN}
    )


async def login(c, name):
    result = await c.post("/api/auth/login", json={"username": f"demo_{name}", "otp": "123456"})
    assert result.status_code == 200, result.text


@pytest.mark.parametrize(
    ("method", "path", "payload"),
    [
        ("GET", "/api/users/search?q=demo", None),
        ("GET", "/api/contacts", None),
        ("POST", "/api/contacts", {"user_id": 2}),
        ("DELETE", "/api/contacts/2", None),
        ("GET", "/api/conversations", None),
        ("POST", "/api/conversations/direct", {"contact_user_id": 2}),
        ("GET", "/api/conversations/1", None),
    ],
)
async def test_unauthenticated_access_rejected(directory, method, path, payload):
    async with client() as c:
        assert (await c.request(method, path, json=payload)).status_code == 401


async def test_user_search_and_phone_privacy(directory):
    factory, ids = directory
    async with factory.begin() as db:
        db.add(
            User(username="phone_fixture", phone_number="+12025550107", display_name="Phone Test")
        )
    async with client() as c:
        await login(c, "alice")
        found = (await c.get("/api/users/search", params={"q": "DEMO"})).json()
        assert {u["id"] for u in found} == {ids["demo_bob"], ids["demo_charlie"], ids["demo_dana"]}
        assert all("phone_number" not in u for u in found)
        assert (await c.get("/api/users/search", params={"q": "%"})).json() == []
        assert (await c.get("/api/users/search", params={"q": " "})).status_code == 422
        phone = await c.get("/api/users/search", params={"q": "+1 (202) 555-0107"})
        assert phone.status_code == 200 and phone.json()[0]["username"] == "phone_fixture"
        assert "phone_number" not in phone.json()[0]
        assert (await c.get("/api/users/search", params={"q": "+1202"})).status_code == 422


async def test_contact_add_duplicate_remove_and_directionality(directory):
    _, ids = directory
    async with client() as bob, client() as dana:
        await login(bob, "bob")
        await login(dana, "dana")
        assert len((await bob.get("/api/contacts")).json()) == 2
        target = ids["demo_dana"]
        outcome = await bob.post("/api/contacts", json={"user_id": target})
        assert outcome.status_code == 201, outcome.text
        assert outcome.json()["user"]["id"] == target
        assert "phone_number" not in outcome.json()["user"]
        assert (await bob.post("/api/contacts", json={"user_id": target})).status_code == 409
        assert (
            await bob.post("/api/contacts", json={"user_id": ids["demo_bob"]})
        ).status_code == 400
        assert (await bob.post("/api/contacts", json={"user_id": 99999})).status_code == 404
        assert (await bob.post("/api/contacts", json={"user_id": True})).status_code == 422
        assert len((await bob.get("/api/contacts", params={"q": "Dana"})).json()) == 1
        assert ids["demo_bob"] not in {
            x["user"]["id"] for x in (await dana.get("/api/contacts")).json()
        }
        assert (await bob.delete(f"/api/contacts/{target}")).status_code == 204
        assert (await bob.delete(f"/api/contacts/{target}")).status_code == 204
        assert len((await bob.get("/api/contacts")).json()) == 2


async def test_conversation_list_preview_unread_and_search(directory):
    _, ids = directory
    async with client() as c:
        await login(c, "alice")
        res = await c.get("/api/conversations")
        assert res.status_code == 200, res.text
        rows = res.json()
        assert len(rows) == 4
        assert [x["updated_at"] for x in rows] == sorted(
            (x["updated_at"] for x in rows), reverse=True
        )
        assert sum(x["unread_count"] for x in rows) == 2
        group = next(x for x in rows if x["type"] == "group")
        assert group["member_count"] == 4 and group["direct_peer"] is None
        assert group["last_message"]["sender_id"] == ids["demo_alice"]
        assert group["unread_count"] == 0
        direct = next(
            x for x in rows if x["direct_peer"] and x["direct_peer"]["username"] == "demo_bob"
        )
        assert direct["unread_count"] == 1 and "demo accounts" in direct["last_message"]["body"]
        assert "phone_number" not in direct["direct_peer"]
        assert (await c.get("/api/conversations", params={"q": "Study"})).json() == [group]
        assert (await c.get("/api/conversations", params={"q": "BOB"})).json() == [direct]
        assert (await c.get("/api/conversations", params={"limit": 1, "offset": 1})).json() == [
            rows[1]
        ]
        assert (await c.get(f"/api/conversations/{direct['id']}")).json() == direct


async def test_direct_create_is_canonical_and_idempotent(directory):
    factory, ids = directory
    async with client() as bob, client() as dana:
        await login(bob, "bob")
        await login(dana, "dana")
        created = await bob.post(
            "/api/conversations/direct", json={"contact_user_id": ids["demo_dana"]}
        )
        assert created.status_code == 201, created.text
        summary = created.json()
        assert (
            summary["member_count"] == 2
            and summary["last_message"] is None
            and summary["unread_count"] == 0
        )
        again = await dana.post(
            "/api/conversations/direct", json={"contact_user_id": ids["demo_bob"]}
        )
        assert again.status_code == 200 and again.json()["id"] == summary["id"]
        assert (
            await bob.post("/api/conversations/direct", json={"contact_user_id": ids["demo_bob"]})
        ).status_code == 400
        assert (
            await bob.post("/api/conversations/direct", json={"contact_user_id": 99999})
        ).status_code == 404
        async with factory() as db:
            key = ":".join(map(str, sorted((ids["demo_bob"], ids["demo_dana"]))))
            assert (
                await db.scalar(
                    select(func.count())
                    .select_from(Conversation)
                    .where(Conversation.direct_key == key)
                )
                == 1
            )
            assert (
                await db.scalar(
                    select(func.count())
                    .select_from(ConversationMember)
                    .where(ConversationMember.conversation_id == summary["id"])
                )
                == 2
            )


async def test_concurrent_direct_create(directory):
    _, ids = directory
    async with client() as bob, client() as dana:
        await login(bob, "bob")
        await login(dana, "dana")
        result = await asyncio.gather(
            bob.post("/api/conversations/direct", json={"contact_user_id": ids["demo_dana"]}),
            dana.post("/api/conversations/direct", json={"contact_user_id": ids["demo_bob"]}),
        )
        assert sorted(r.status_code for r in result) == [200, 201]
        assert result[0].json()["id"] == result[1].json()["id"]


async def test_existing_seed_chat_and_contact_removal_preserve_history(directory):
    _, ids = directory
    async with client() as c:
        await login(c, "alice")
        created = await c.post(
            "/api/conversations/direct", json={"contact_user_id": ids["demo_bob"]}
        )
        assert created.status_code == 200
        cid = created.json()["id"]
        assert (await c.delete(f"/api/contacts/{ids['demo_bob']}")).status_code == 204
        assert (await c.get(f"/api/conversations/{cid}")).json()["last_message"] is not None


async def test_membership_and_rejoin_boundary(directory):
    factory, ids = directory
    async with client() as alice, client() as charlie:
        await login(alice, "alice")
        await login(charlie, "charlie")
        rows = (await alice.get("/api/conversations")).json()
        direct = next(
            x for x in rows if x["direct_peer"] and x["direct_peer"]["username"] == "demo_bob"
        )
        group = next(x for x in rows if x["type"] == "group")
        assert (await charlie.get(f"/api/conversations/{direct['id']}")).status_code == 404
        async with factory.begin() as db:
            await db.execute(
                update(ConversationMember)
                .where(
                    ConversationMember.conversation_id == group["id"],
                    ConversationMember.user_id == ids["demo_charlie"],
                )
                .values(joined_at=group["updated_at"] + 1)
            )
        group_view = (await charlie.get(f"/api/conversations/{group['id']}")).json()
        assert group_view["last_message"] is None and group_view["unread_count"] == 0
        async with factory.begin() as db:
            await db.execute(
                update(ConversationMember)
                .where(
                    ConversationMember.conversation_id == group["id"],
                    ConversationMember.user_id == ids["demo_charlie"],
                )
                .values(left_at=group["updated_at"] + 2)
            )
        assert (await charlie.get(f"/api/conversations/{group['id']}")).status_code == 404
        assert group["id"] not in {
            x["id"] for x in (await charlie.get("/api/conversations")).json()
        }


async def test_cross_origin_mutations_denied(directory):
    _, ids = directory
    async with client() as c:
        await login(c, "alice")
        c.headers["Origin"] = "https://untrusted.example"
        assert (await c.post("/api/contacts", json={"user_id": ids["demo_bob"]})).status_code == 403
        assert (
            await c.post("/api/conversations/direct", json={"contact_user_id": ids["demo_bob"]})
        ).status_code == 403
        assert (await c.delete(f"/api/contacts/{ids['demo_bob']}")).status_code == 403

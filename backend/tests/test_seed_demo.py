"""Seed dataset acceptance, repeatability, collision and authentication tests."""

from pathlib import Path

import pytest
from alembic.config import Config
from httpx import ASGITransport, AsyncClient
from sqlalchemy import delete, func, select, text, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import async_sessionmaker

from alembic import command
from app.core.config import Settings, get_settings
from app.core.rate_limit import AuthRateLimiter, get_auth_limiter
from app.db.session import create_db_engine, get_db_session
from app.main import app
from app.models import (
    Contact,
    Conversation,
    ConversationMember,
    Message,
    MessageReceipt,
    User,
    UserSession,
)
from app.services.demo_seed import SeedConflict, SeedResult, seed_demo

BACKEND = Path(__file__).resolve().parents[1]
MODELS = (User, Contact, Conversation, ConversationMember, Message, MessageReceipt, UserSession)


@pytest.fixture
def db_url(tmp_path):
    url = f"sqlite+aiosqlite:///{(tmp_path / 'seed.sqlite3').as_posix()}"
    cfg = Config(str(BACKEND / "alembic.ini"))
    cfg.set_main_option("sqlalchemy.url", url)
    command.upgrade(cfg, "head")
    return url


@pytest.fixture
async def factory(db_url):
    engine = create_db_engine(db_url)
    try:
        yield async_sessionmaker(engine, expire_on_commit=False)
    finally:
        await engine.dispose()


async def run_seed(factory):
    async with factory() as db:
        return await seed_demo(db)


async def counts(factory):
    async with factory() as db:
        return tuple([await db.scalar(select(func.count()).select_from(model)) for model in MODELS])


async def snapshot(factory):
    async with factory() as db:
        return {
            model.__tablename__: sorted(
                [tuple(row) for row in (await db.execute(select(model.__table__))).all()],
                key=repr,
            )
            for model in MODELS
        }


async def test_seed_exact_counts_and_valid_relationships(factory):
    result = await run_seed(factory)
    assert result == SeedResult(True, 4, 10, 4, 10, 15, 25)
    assert await counts(factory) == (4, 10, 4, 10, 15, 25, 0)
    async with factory() as db:
        users = {u.username: u for u in (await db.scalars(select(User))).all()}
        assert set(users) == {"demo_alice", "demo_bob", "demo_charlie", "demo_dana"}
        assert all(user.phone_number is None for user in users.values())
        assert (
            len((await db.scalars(select(Conversation).where(Conversation.type == "direct"))).all())
            == 3
        )
        group = await db.scalar(select(Conversation).where(Conversation.type == "group"))
        assert group is not None and group.name == "Demo Study Group"
        members = (
            await db.scalars(
                select(ConversationMember).where(ConversationMember.conversation_id == group.id)
            )
        ).all()
        assert len(members) == 4
        assert [m.user_id for m in members if m.role == "admin"] == [users["demo_alice"].id]
        assert all(m.left_at is None for m in members)
        assert (await db.execute(text("PRAGMA foreign_key_check"))).all() == []


async def test_sample_message_receipts_and_chronology(factory):
    await run_seed(factory)
    async with factory() as db:
        conversations = (await db.scalars(select(Conversation))).all()
        for conv in conversations:
            membership = (
                await db.scalars(
                    select(ConversationMember).where(ConversationMember.conversation_id == conv.id)
                )
            ).all()
            member_ids = {m.user_id for m in membership}
            msg = (
                await db.scalars(
                    select(Message).where(Message.conversation_id == conv.id).order_by(Message.id)
                )
            ).all()
            assert msg and conv.updated_at == max(m.created_at for m in msg)
            assert [m.created_at for m in msg] == sorted(m.created_at for m in msg)
            if conv.type == "direct":
                assert conv.direct_key == ":".join(map(str, sorted(member_ids)))
            for item in msg:
                assert item.sender_id in member_ids and item.created_at >= conv.created_at
                receipts = (
                    await db.scalars(
                        select(MessageReceipt).where(MessageReceipt.message_id == item.id)
                    )
                ).all()
                assert {r.recipient_id for r in receipts} == member_ids - {item.sender_id}
                for r in receipts:
                    assert r.delivered_at is None or r.delivered_at >= item.created_at
                    assert r.read_at is None or item.created_at <= r.delivered_at <= r.read_at
        assert (
            await db.scalar(
                select(func.count())
                .select_from(MessageReceipt)
                .where(MessageReceipt.delivered_at.is_(None))
            )
            == 2
        )
        assert (
            await db.scalar(
                select(func.count())
                .select_from(MessageReceipt)
                .where(MessageReceipt.delivered_at.is_not(None), MessageReceipt.read_at.is_(None))
            )
            == 2
        )
        assert (
            await db.scalar(
                select(func.count())
                .select_from(MessageReceipt)
                .where(MessageReceipt.read_at.is_not(None))
            )
            == 21
        )
        alice = await db.scalar(select(User).where(User.username == "demo_alice"))
        assert (
            await db.scalar(
                select(func.count())
                .select_from(MessageReceipt)
                .where(MessageReceipt.recipient_id == alice.id, MessageReceipt.read_at.is_(None))
            )
            == 2
        )


async def test_seed_second_run_is_exact_noop(factory):
    assert (await run_seed(factory)).created
    before = await snapshot(factory)
    result = await run_seed(factory)
    assert result == SeedResult(False, 0, 0, 0, 0, 0, 0)
    assert await snapshot(factory) == before


async def test_seed_preserves_non_demo_data(factory):
    async with factory.begin() as db:
        db.add(User(username="independent", display_name="Existing user"))
    await run_seed(factory)
    async with factory() as db:
        row = await db.scalar(select(User).where(User.username == "independent"))
        assert row is not None and row.display_name == "Existing user"
    assert await counts(factory) == (5, 10, 4, 10, 15, 25, 0)


async def test_seed_does_not_reset_modified_demo_profile_or_membership(factory):
    await run_seed(factory)
    async with factory.begin() as db:
        await db.execute(
            update(User).where(User.username == "demo_alice").values(display_name="Edited name")
        )
        group = await db.scalar(select(Conversation).where(Conversation.type == "group"))
        dana = await db.scalar(select(User).where(User.username == "demo_dana"))
        await db.execute(
            update(ConversationMember)
            .where(
                ConversationMember.conversation_id == group.id,
                ConversationMember.user_id == dana.id,
            )
            .values(left_at=group.updated_at)
        )
    before = await snapshot(factory)
    assert not (await run_seed(factory)).created
    assert await snapshot(factory) == before


@pytest.mark.parametrize(
    "usernames",
    [
        ["demo_alice"],
        ["demo_alice", "demo_bob", "demo_charlie", "demo_dana"],
    ],
)
async def test_reserved_username_collision_aborts_without_changes(factory, usernames):
    async with factory.begin() as db:
        db.add_all(User(username=name, display_name="Not seeded") for name in usernames)
    before = await snapshot(factory)
    with pytest.raises(SeedConflict):
        await run_seed(factory)
    assert await snapshot(factory) == before


async def test_partial_seed_removed_message_aborts_without_changes(factory):
    await run_seed(factory)
    async with factory.begin() as db:
        await db.execute(delete(Message).where(Message.client_message_id == "seed:v1:ab-01"))
    before = await snapshot(factory)
    with pytest.raises(SeedConflict):
        await run_seed(factory)
    assert await snapshot(factory) == before


async def test_seed_rolls_back_all_tables_on_failure(factory):
    async with factory.begin() as db:
        await db.execute(
            text(
                "CREATE TRIGGER force_seed_error BEFORE INSERT ON message_receipts "
                "BEGIN SELECT RAISE(ABORT, 'forced seed failure'); END"
            )
        )
    with pytest.raises(IntegrityError):
        await run_seed(factory)
    assert await counts(factory) == (0, 0, 0, 0, 0, 0, 0)


async def test_all_demo_users_can_authenticate(factory):
    await run_seed(factory)
    settings = Settings(
        _env_file=None, app_env="test", demo_otp="123456", allowed_origins=["http://localhost:3000"]
    )
    limiter = AuthRateLimiter()

    async def override():
        async with factory() as db:
            yield db

    app.dependency_overrides[get_db_session] = override
    app.dependency_overrides[get_settings] = lambda: settings
    app.dependency_overrides[get_auth_limiter] = lambda: limiter
    try:
        for name in ["alice", "bob", "charlie", "dana"]:
            async with AsyncClient(
                transport=ASGITransport(app=app),
                base_url="http://test",
                headers={"Origin": "http://localhost:3000"},
            ) as client:
                response = await client.post(
                    "/api/auth/login",
                    json={
                        "username": f"demo_{name}",
                        "otp": "123456",
                    },
                )
                assert response.status_code == 200, response.text
                assert response.json()["username"] == f"demo_{name}"
                assert (await client.get("/api/auth/me")).status_code == 200
                assert (await client.post("/api/auth/logout")).status_code == 204
                assert (await client.get("/api/auth/me")).status_code == 401
    finally:
        for key in (get_db_session, get_settings, get_auth_limiter):
            app.dependency_overrides.pop(key, None)
    async with factory() as db:
        assert (
            await db.scalar(
                select(func.count())
                .select_from(UserSession)
                .where(UserSession.revoked_at.is_(None))
            )
            == 0
        )

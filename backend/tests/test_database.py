"""Database foundation tests exercise the real Alembic migration."""

import sqlite3
from pathlib import Path

import pytest
from alembic.config import Config
from sqlalchemy import delete, func, insert, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import async_sessionmaker
from sqlalchemy.orm import selectinload

from alembic import command
from app.db.base import Base
from app.db.session import BUSY_TIMEOUT_MS, create_db_engine
from app.models import (
    Contact,
    Conversation,
    ConversationMember,
    Message,
    MessageReaction,
    MessageReceipt,
    User,
    UserSession,
)

TABLES = {
    "users",
    "sessions",
    "contacts",
    "conversations",
    "conversation_members",
    "messages",
    "message_receipts",
    "message_reactions",
    "message_attachments",
}
BACKEND = Path(__file__).resolve().parents[1]


def migration_config(path: Path) -> Config:
    config = Config(str(BACKEND / "alembic.ini"))
    config.set_main_option("sqlalchemy.url", f"sqlite+aiosqlite:///{path.as_posix()}")
    return config


@pytest.fixture
def database(tmp_path):
    path = tmp_path / "test.sqlite3"
    command.upgrade(migration_config(path), "head")
    return path


@pytest.fixture
async def engine(database):
    instance = create_db_engine(f"sqlite+aiosqlite:///{database.as_posix()}")
    try:
        yield instance
    finally:
        await instance.dispose()


@pytest.fixture
async def sessions(engine):
    return async_sessionmaker(engine, expire_on_commit=False)


@pytest.fixture
async def seeded(sessions):
    async with sessions.begin() as session:
        session.add_all(
            [
                User(id=1, username="alice", display_name="Alice", created_at=100),
                User(id=2, username="bob", display_name="Bob", created_at=100),
                User(id=3, phone_number="+910000000003", display_name="Charlie", created_at=100),
            ]
        )
        await session.flush()
        session.add(
            UserSession(id=1, token_hash="a" * 64, user_id=1, created_at=100, expires_at=2000)
        )
        session.add(Contact(owner_id=1, contact_user_id=2, created_at=100))
        session.add_all(
            [
                Conversation(
                    id=1,
                    type="direct",
                    direct_key="1:2",
                    created_by=1,
                    created_at=100,
                    updated_at=101,
                ),
                Conversation(
                    id=2, type="group", name="Friends", created_by=1, created_at=100, updated_at=101
                ),
            ]
        )
        await session.flush()
        session.add_all(
            [
                ConversationMember(conversation_id=1, user_id=1, role="member", joined_at=100),
                ConversationMember(conversation_id=1, user_id=2, role="member", joined_at=100),
                ConversationMember(conversation_id=2, user_id=1, role="admin", joined_at=100),
                ConversationMember(conversation_id=2, user_id=2, role="member", joined_at=100),
                ConversationMember(conversation_id=2, user_id=3, role="member", joined_at=100),
            ]
        )
        session.add(
            Message(
                id=1,
                conversation_id=2,
                sender_id=1,
                client_message_id="first",
                body="Hello group",
                created_at=101,
            )
        )
        await session.flush()
        session.add_all(
            [
                MessageReceipt(message_id=1, recipient_id=2, delivered_at=102, read_at=103),
                MessageReceipt(message_id=1, recipient_id=3),
                MessageReaction(message_id=1, user_id=2, emoji="👍", created_at=103),
            ]
        )
    return sessions


def test_migration_tables_and_revision(database):
    with sqlite3.connect(database) as connection:
        actual = {
            row[0]
            for row in connection.execute(
                "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
            )
        }
        assert actual == TABLES | {"alembic_version"}
        assert connection.execute("SELECT version_num FROM alembic_version").fetchone() == ("0003",)
        assert connection.execute("PRAGMA foreign_key_check").fetchall() == []
    assert set(Base.metadata.tables) == TABLES
    command.check(migration_config(database))


def test_downgrade_and_reupgrade(database):
    config = migration_config(database)
    command.downgrade(config, "base")
    with sqlite3.connect(database) as connection:
        existing = {
            row[0]
            for row in connection.execute("SELECT name FROM sqlite_master WHERE type='table'")
        }
        assert not existing.intersection(TABLES)
    command.upgrade(config, "head")
    with sqlite3.connect(database) as connection:
        assert connection.execute("SELECT version_num FROM alembic_version").fetchone() == ("0003",)
        assert connection.execute("PRAGMA foreign_key_check").fetchall() == []


async def test_pragmas_on_separate_connections(engine):
    async with engine.connect() as first, engine.connect() as second:
        for connection in [first, second]:
            assert (await connection.execute(text("PRAGMA foreign_keys"))).scalar() == 1
            assert (await connection.execute(text("PRAGMA journal_mode"))).scalar() == "wal"
            assert (
                await connection.execute(text("PRAGMA busy_timeout"))
            ).scalar() == BUSY_TIMEOUT_MS


async def test_relationships_and_group_receipts(seeded):
    async with seeded() as session:
        group = await session.scalar(
            select(Conversation)
            .where(Conversation.id == 2)
            .options(
                selectinload(Conversation.members),
                selectinload(Conversation.messages).selectinload(Message.receipts),
                selectinload(Conversation.messages).selectinload(Message.reactions),
            )
        )
        assert group is not None
        assert {member.user_id for member in group.members} == {1, 2, 3}
        assert [member.user_id for member in group.members if member.role == "admin"] == [1]
        assert len(group.messages) == 1
        message = group.messages[0]
        assert {receipt.recipient_id: receipt.read_at for receipt in message.receipts} == {
            2: 103,
            3: None,
        }
        assert [(reaction.user_id, reaction.emoji) for reaction in message.reactions] == [(2, "👍")]


@pytest.mark.parametrize(
    ("model", "values"),
    [
        (User, {"display_name": "No identifier"}),
        (User, {"username": "ALICE", "display_name": "Duplicate"}),
        (User, {"phone_number": "+910000000003", "display_name": "Duplicate"}),
        (User, {"username": "new", "display_name": " "}),
        (User, {"username": " ", "phone_number": "+910000000004", "display_name": "Blank"}),
        (
            UserSession,
            {"user_id": 999, "token_hash": "b" * 64, "created_at": 100, "expires_at": 200},
        ),
        (UserSession, {"user_id": 1, "token_hash": "short", "created_at": 100, "expires_at": 200}),
        (UserSession, {"user_id": 1, "token_hash": "a" * 64, "created_at": 100, "expires_at": 200}),
        (UserSession, {"user_id": 1, "token_hash": "b" * 64, "created_at": 100, "expires_at": 90}),
        (Contact, {"owner_id": 1, "contact_user_id": 1}),
        (Contact, {"owner_id": 1, "contact_user_id": 2}),
        (Contact, {"owner_id": 1, "contact_user_id": 999}),
        (Conversation, {"type": "direct", "direct_key": "1:2", "created_by": 1}),
        (Conversation, {"type": "direct", "created_by": 1}),
        (Conversation, {"type": "group", "created_by": 1}),
        (Conversation, {"type": "group", "name": "X", "direct_key": "1:3", "created_by": 1}),
        (Conversation, {"type": "unknown", "name": "X", "created_by": 1}),
        (ConversationMember, {"conversation_id": 1, "user_id": 3, "role": "owner"}),
        (
            ConversationMember,
            {"conversation_id": 1, "user_id": 3, "joined_at": 200, "left_at": 100},
        ),
        (ConversationMember, {"conversation_id": 1, "user_id": 2}),
        (
            Message,
            {
                "conversation_id": 2,
                "sender_id": 1,
                "client_message_id": "first",
                "body": "duplicate",
            },
        ),
        (
            Message,
            {"conversation_id": 999, "sender_id": 1, "client_message_id": "bad", "body": "orphan"},
        ),
        (
            Message,
            {"conversation_id": 2, "sender_id": 999, "client_message_id": "bad", "body": "orphan"},
        ),
        (
            Message,
            {"conversation_id": 2, "sender_id": 1, "client_message_id": "blank", "body": " "},
        ),
        (MessageReceipt, {"message_id": 1, "recipient_id": 2}),
        (MessageReceipt, {"message_id": 999, "recipient_id": 2}),
        (MessageReceipt, {"message_id": 1, "recipient_id": 1, "read_at": 103}),
        (MessageReceipt, {"message_id": 1, "recipient_id": 1, "delivered_at": 105, "read_at": 103}),
        (MessageReaction, {"message_id": 1, "user_id": 2, "emoji": "❤️"}),
        (MessageReaction, {"message_id": 1, "user_id": 3, "emoji": " "}),
        (MessageReaction, {"message_id": 999, "user_id": 2, "emoji": "👍"}),
    ],
)
async def test_constraint_rejections(seeded, model, values):
    async with seeded() as session:
        with pytest.raises(IntegrityError):
            async with session.begin():
                await session.execute(insert(model).values(**values))
        assert await session.scalar(select(func.count()).select_from(User)) == 3


async def test_directional_contacts_and_nullable_unique_keys(seeded):
    async with seeded.begin() as session:
        session.add(Contact(owner_id=2, contact_user_id=1))
        session.add(Conversation(type="group", name="Another", created_by=1))
        session.add(User(username="charlie2", display_name="New User"))
    async with seeded() as session:
        assert await session.scalar(select(func.count()).select_from(Contact)) == 2
        assert await session.scalar(select(func.count()).select_from(Conversation)) == 3


async def test_message_ids_are_not_reused_and_children_cascade(seeded):
    async with seeded.begin() as session:
        await session.execute(delete(Message).where(Message.id == 1))
    async with seeded.begin() as session:
        assert await session.scalar(select(func.count()).select_from(MessageReceipt)) == 0
        assert await session.scalar(select(func.count()).select_from(MessageReaction)) == 0
        message = Message(conversation_id=2, sender_id=1, client_message_id="next", body="new")
        session.add(message)
        await session.flush()
        assert message.id > 1


async def test_conversation_cascade_preserves_users(seeded):
    async with seeded.begin() as session:
        group = await session.scalar(
            select(Conversation)
            .where(Conversation.id == 2)
            .options(selectinload(Conversation.members), selectinload(Conversation.messages))
        )
        assert group is not None
        await session.delete(group)
    async with seeded() as session:
        assert await session.scalar(select(func.count()).select_from(Message)) == 0
        assert await session.scalar(select(func.count()).select_from(MessageReceipt)) == 0
        assert await session.scalar(select(func.count()).select_from(MessageReaction)) == 0
        assert await session.scalar(select(func.count()).select_from(ConversationMember)) == 2
        assert await session.scalar(select(func.count()).select_from(User)) == 3


async def test_user_delete_restricted_by_history(seeded):
    async with seeded() as session:
        with pytest.raises(IntegrityError):
            async with session.begin():
                await session.execute(delete(User).where(User.id == 1))
        assert await session.get(User, 1) is not None


async def test_contact_and_session_cascade_for_unreferenced_user(seeded):
    async with seeded.begin() as session:
        user = User(username="temporary", display_name="Temporary")
        session.add(user)
        await session.flush()
        user_id = user.id
        session.add(
            UserSession(user_id=user_id, token_hash="b" * 64, created_at=100, expires_at=200)
        )
        session.add(Contact(owner_id=1, contact_user_id=user_id))
    async with seeded.begin() as session:
        await session.execute(delete(User).where(User.id == user_id))
    async with seeded() as session:
        assert (
            await session.scalar(
                select(func.count()).select_from(Contact).where(Contact.contact_user_id == user_id)
            )
            == 0
        )
        assert (
            await session.scalar(
                select(func.count()).select_from(UserSession).where(UserSession.user_id == user_id)
            )
            == 0
        )


async def test_failed_transaction_rolls_back_message(seeded):
    async with seeded() as session:
        with pytest.raises(IntegrityError):
            async with session.begin():
                message = Message(
                    conversation_id=2,
                    sender_id=1,
                    client_message_id="atomic",
                    body="Will roll back",
                )
                session.add(message)
                await session.flush()
                session.add(MessageReceipt(message_id=message.id, recipient_id=999))
                await session.flush()
        assert (
            await session.scalar(select(Message).where(Message.client_message_id == "atomic"))
            is None
        )


async def test_data_persists_after_engine_reopen(seeded, database):
    async with seeded.begin() as session:
        session.add(
            Message(
                conversation_id=1, sender_id=2, client_message_id="persistent", body="Persisted"
            )
        )
    reopened = create_db_engine(f"sqlite+aiosqlite:///{database.as_posix()}")
    try:
        async with async_sessionmaker(reopened)() as session:
            message = await session.scalar(
                select(Message).where(Message.client_message_id == "persistent")
            )
            assert message is not None and message.body == "Persisted"
            assert await session.scalar(select(func.count()).select_from(MessageReceipt)) == 2
            assert (await session.execute(text("PRAGMA foreign_key_check"))).all() == []
    finally:
        await reopened.dispose()


def test_quote_migration_preserves_existing_messages_and_receipts(tmp_path):
    path = tmp_path / "existing.sqlite3"
    config = migration_config(path)
    command.upgrade(config, "0001")
    with sqlite3.connect(path) as db:
        db.execute("PRAGMA foreign_keys=ON")
        db.execute(
            "INSERT INTO users(id, username, display_name, created_at) VALUES (1,'old_a','A',1),(2,'old_b','B',1)"
        )
        db.execute(
            "INSERT INTO conversations(id,type,direct_key,created_by,created_at,updated_at) VALUES (1,'direct','1:2',1,1,1)"
        )
        db.execute(
            "INSERT INTO messages(id,conversation_id,sender_id,client_message_id,body,created_at) VALUES (1,1,1,'old-message','Keep me',2)"
        )
        db.execute(
            "INSERT INTO message_receipts(message_id,recipient_id,delivered_at,read_at) VALUES (1,2,3,4)"
        )
    command.upgrade(config, "head")
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT body,reply_to_id FROM messages WHERE id=1").fetchone() == (
            "Keep me",
            None,
        )
        assert db.execute("SELECT delivered_at,read_at FROM message_receipts").fetchone() == (3, 4)
        assert db.execute("PRAGMA foreign_key_check").fetchall() == []

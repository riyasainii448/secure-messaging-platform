# ruff: noqa: F811
"""Persistent messaging regression against migrated and seeded SQLite."""

import asyncio

import pytest
from sqlalchemy import func, select, update
from test_directory import client, directory, login, migrated  # noqa: F401

from app.models import Conversation, ConversationMember, Message, MessageReceipt


async def chat(c, peer):
    rows = (await c.get("/api/conversations")).json()
    return next(
        x for x in rows if x["direct_peer"] and x["direct_peer"]["username"] == f"demo_{peer}"
    )


async def send(c, cid, body="A real message", key="test-message-001"):
    return await c.post(
        f"/api/conversations/{cid}/messages", json={"body": body, "client_message_id": key}
    )


async def test_history_chronology_and_cursor(directory):
    async with client() as c:
        await login(c, "alice")
        cid = (await chat(c, "bob"))["id"]
        first = await c.get(f"/api/conversations/{cid}/messages", params={"limit": 2})
        assert first.status_code == 200
        data = first.json()
        assert data["has_more"] and len(data["messages"]) == 2
        second = (
            await c.get(
                f"/api/conversations/{cid}/messages",
                params={"before_id": data["next_before_id"], "limit": 2},
            )
        ).json()
        last = (
            await c.get(
                f"/api/conversations/{cid}/messages",
                params={"before_id": second["next_before_id"], "limit": 2},
            )
        ).json()
        ids = [m["id"] for m in last["messages"] + second["messages"] + data["messages"]]
        assert ids == sorted(set(ids)) and len(ids) == 5 and not last["has_more"]
        assert last["next_before_id"] is None
        assert all("sender_name" in m for m in data["messages"])


async def test_durable_send_receipts_preview_and_retry(directory):
    factory, ids = directory
    async with client() as alice, client() as bob:
        await login(alice, "alice")
        await login(bob, "bob")
        cid = (await chat(alice, "bob"))["id"]
        result = await send(alice, cid, "Hello Bob")
        assert result.status_code == 201, result.text
        item = result.json()
        assert item["sender_id"] == ids["demo_alice"] and item["body"] == "Hello Bob"
        replay = await send(alice, cid, "Hello Bob")
        assert replay.status_code == 200 and replay.json() == item
        history = (await bob.get(f"/api/conversations/{cid}/messages")).json()["messages"]
        assert history[-1] == item
        preview = (await bob.get(f"/api/conversations/{cid}")).json()
        assert preview["last_message"]["id"] == item["id"] and preview["unread_count"] >= 1
        async with factory() as db:
            receipts = (
                await db.scalars(
                    select(MessageReceipt).where(MessageReceipt.message_id == item["id"])
                )
            ).all()
            assert len(receipts) == 1 and receipts[0].recipient_id == ids["demo_bob"]
            assert receipts[0].delivered_at is None and receipts[0].read_at is None
            assert (
                await db.scalar(
                    select(func.count())
                    .select_from(Message)
                    .where(Message.client_message_id == "test-message-001")
                )
                == 1
            )


async def test_retry_payload_and_conversation_conflict(directory):
    async with client() as c:
        await login(c, "alice")
        bob = (await chat(c, "bob"))["id"]
        charlie = (await chat(c, "charlie"))["id"]
        assert (await send(c, bob)).status_code == 201
        assert (await send(c, bob, "Different")).status_code == 409
        assert (await send(c, charlie)).status_code == 409


async def test_concurrent_same_send_id(directory):
    async with client() as a, client() as b:
        await login(a, "alice")
        await login(b, "alice")
        cid = (await chat(a, "bob"))["id"]
        results = await asyncio.gather(send(a, cid), send(b, cid))
        assert sorted(x.status_code for x in results) == [200, 201]
        assert results[0].json()["id"] == results[1].json()["id"]


async def test_nonmember_and_unauthenticated_denied(directory):
    async with client() as a, client() as other, client() as anon:
        await login(a, "alice")
        await login(other, "charlie")
        cid = (await chat(a, "bob"))["id"]
        assert (await other.get(f"/api/conversations/{cid}/messages")).status_code == 404
        assert (await send(other, cid)).status_code == 404
        assert (await anon.get(f"/api/conversations/{cid}/messages")).status_code == 401
        assert (await send(anon, cid)).status_code == 401


@pytest.mark.parametrize(
    "body,key",
    [
        ("", "test-message-001"),
        ("   ", "test-message-001"),
        ("x" * 4001, "test-message-001"),
        ("hello", "short"),
        ("hello", "bad token with spaces"),
        ("a\x00b", "test-message-001"),
    ],
)
async def test_validation(directory, body, key):
    async with client() as c:
        await login(c, "alice")
        cid = (await chat(c, "bob"))["id"]
        assert (await send(c, cid, body, key)).status_code == 422


async def test_group_recipient_rows_and_removed_member(directory):
    factory, ids = directory
    async with client() as a, client() as b:
        await login(a, "alice")
        await login(b, "bob")
        group = next(x for x in (await a.get("/api/conversations")).json() if x["type"] == "group")
        cid = group["id"]
        item = (await send(a, cid, "Group fixture")).json()
        async with factory() as db:
            recipients = (
                await db.scalars(
                    select(MessageReceipt.recipient_id).where(
                        MessageReceipt.message_id == item["id"]
                    )
                )
            ).all()
            assert set(recipients) == {ids["demo_bob"], ids["demo_charlie"], ids["demo_dana"]}
        async with factory.begin() as db:
            await db.execute(
                update(ConversationMember)
                .where(
                    ConversationMember.conversation_id == cid,
                    ConversationMember.user_id == ids["demo_bob"],
                )
                .values(left_at=item["created_at"])
            )
        assert (await send(b, cid)).status_code == 404
        assert (await b.get(f"/api/conversations/{cid}/messages")).status_code == 404


async def test_rejoining_member_cannot_read_old_history(directory):
    factory, ids = directory
    async with client() as a, client() as b:
        await login(a, "alice")
        await login(b, "bob")
        group = next(x for x in (await a.get("/api/conversations")).json() if x["type"] == "group")
        async with factory.begin() as db:
            await db.execute(
                update(ConversationMember)
                .where(
                    ConversationMember.conversation_id == group["id"],
                    ConversationMember.user_id == ids["demo_bob"],
                )
                .values(joined_at=group["updated_at"] + 1)
            )
        assert (await b.get(f"/api/conversations/{group['id']}/messages")).json()["messages"] == []


async def test_origin_and_no_database_change(directory):
    factory, ids = directory
    async with client() as c:
        await login(c, "alice")
        cid = (await chat(c, "bob"))["id"]
        c.headers["Origin"] = "https://untrusted.example"
        assert (await send(c, cid)).status_code == 403
        async with factory() as db:
            assert (
                await db.scalar(
                    select(func.count())
                    .select_from(Message)
                    .where(
                        Message.sender_id == ids["demo_alice"],
                        Message.client_message_id == "test-message-001",
                    )
                )
                == 0
            )
            assert await db.scalar(select(Conversation.id).where(Conversation.id == cid)) == cid

# ruff: noqa: F811
"""Quote persistence, idempotency and per-member redaction."""

import pytest
from test_directory import client, directory, login, migrated  # noqa: F401
from test_messaging import chat
from test_realtime import connect, emit, event, ready, socket_db  # noqa: F401


async def send(c, cid, key, body, quote=None):
    return await c.post(
        f"/api/conversations/{cid}/messages",
        json={"client_message_id": key, "body": body, "reply_to_id": quote},
    )


async def test_quote_persists_and_is_idempotent(directory):
    async with client() as a, client() as b:
        await login(a, "alice")
        await login(b, "bob")
        cid = (await chat(a, "bob"))["id"]
        target = (await send(a, cid, "quote-target-01", "Original text")).json()
        result = await send(b, cid, "quote-reply-01", "My answer", target["id"])
        assert result.status_code == 201
        reply = result.json()
        assert reply["reply_to"]["body"] == "Original text"
        assert reply["reply_to"]["sender_name"] == "Alice Example"
        assert not reply["reply_unavailable"]
        replay = await send(b, cid, "quote-reply-01", "My answer", target["id"])
        assert replay.status_code == 200 and replay.json()["id"] == reply["id"]
        assert (await send(b, cid, "quote-reply-01", "My answer")).status_code == 409
        for c in (a, b):
            history = (await c.get(f"/api/conversations/{cid}/messages")).json()["messages"]
            assert [m["id"] for m in history].count(reply["id"]) == 1
            assert history[-1]["reply_to"] == reply["reply_to"]


@pytest.mark.parametrize("quote", [0, -1, True, "1"])
async def test_invalid_quote_id(directory, quote):
    async with client() as a:
        await login(a, "alice")
        cid = (await chat(a, "bob"))["id"]
        assert (await send(a, cid, "invalid-quote-01", "No", quote)).status_code == 422


async def test_quote_from_other_conversation_or_missing_is_rejected(directory):
    async with client() as a:
        await login(a, "alice")
        cid = (await chat(a, "bob"))["id"]
        other = (await chat(a, "charlie"))["id"]
        target = (await send(a, other, "private-other-01", "Other chat")).json()
        assert (await send(a, cid, "wrong-quote-01", "No", target["id"])).status_code == 404
        assert (await send(a, cid, "missing-quote-01", "No", 999999)).status_code == 404


async def test_group_quote_redacts_prejoin_history_on_rest_pending_and_socket(socket_db):
    _, ids = socket_db
    async with client() as a, client() as b, client() as c:
        await login(a, "alice")
        await login(b, "bob")
        await login(c, "charlie")
        group = await a.post(
            "/api/conversations/groups",
            json={
                "name": "Quote group",
                "member_ids": [ids["demo_bob"]],
            },
        )
        assert group.status_code == 201
        cid = group.json()["id"]
        old = (await send(a, cid, "old-secret-01", "Pre-join secret")).json()
        assert (
            await a.post(f"/api/conversations/{cid}/members", json={"user_id": ids["demo_charlie"]})
        ).status_code == 200
        assert (await send(c, cid, "blocked-old-01", "Cannot quote", old["id"])).status_code == 404
        async with connect(a) as (ai, ao), connect(b) as (_, bo), connect(c) as (_, co):
            await ready(ao)
            await ready(bo)
            await ready(co)
            await emit(
                ai,
                "message.send",
                {
                    "conversation_id": cid,
                    "client_message_id": "group-quote-01",
                    "body": "New public reply",
                    "reply_to_id": old["id"],
                },
            )
            ack = await event(ao, "message.ack")
            assert ack["reply_to"]["body"] == "Pre-join secret"
            assert (await event(bo, "message.new"))["reply_to"]["body"] == "Pre-join secret"
            received = await event(co, "message.new")
            assert received["id"] == ack["id"]
            assert received["reply_to"] is None and received["reply_unavailable"]
            history = (await c.get(f"/api/conversations/{cid}/messages")).json()["messages"]
            assert history == [received]
            pending = (await c.get("/api/messages/pending")).json()
            pending_reply = next(m for m in pending if m["id"] == ack["id"])
            assert pending_reply["reply_to"] is None and pending_reply["reply_unavailable"]
            assert "Pre-join secret" not in str(pending_reply)

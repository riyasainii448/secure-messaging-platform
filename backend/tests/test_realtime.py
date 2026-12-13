# ruff: noqa: F811
"""Real ASGI WebSocket and receipt integration on an isolated migrated database."""

import asyncio
import json
from contextlib import asynccontextmanager

import pytest
from test_directory import client, directory, login, migrated  # noqa: F401

from app.api import realtime
from app.main import app
from app.models import MessageReceipt
from app.services.realtime_hub import hub


@asynccontextmanager
async def connect(http, *, origin="http://localhost:3000", ticket=None):
    inbox, outbox = asyncio.Queue(), asyncio.Queue()
    token = http.cookies.get("smp_session")
    headers = [(b"origin", origin.encode())]
    if token and ticket is None:
        headers.append((b"cookie", f"smp_session={token}".encode()))
    scope = {
        "type": "websocket",
        "asgi": {"version": "3.0"},
        "scheme": "ws",
        "path": "/ws",
        "raw_path": b"/ws",
        "query_string": b"",
        "headers": headers,
        "server": ("test", 80),
        "client": ("127.0.0.1", 12345),
        "subprotocols": ["pingnal.v1", "ticket." + ticket] if ticket else [],
        "root_path": "",
    }
    await inbox.put({"type": "websocket.connect"})
    task = asyncio.create_task(app(scope, inbox.get, outbox.put))
    try:
        yield inbox, outbox
    finally:
        await inbox.put({"type": "websocket.disconnect", "code": 1000})
        await asyncio.wait_for(task, 5)


async def event(outbox, kind):
    async def consume():
        while True:
            raw = await outbox.get()
            if raw["type"] == kind:
                return raw
            if raw["type"] == "websocket.send":
                data = json.loads(raw["text"])
                if data["type"] == kind:
                    return data["payload"]

    return await asyncio.wait_for(consume(), 3)


async def emit(inbox, kind, payload):
    await inbox.put(
        {"type": "websocket.receive", "text": json.dumps({"type": kind, "payload": payload})}
    )


async def ready(outbox):
    await event(outbox, "websocket.accept")
    return await event(outbox, "connection.ready")


async def direct(http, peer):
    rows = (await http.get("/api/conversations")).json()
    return next(
        x["id"] for x in rows if x["direct_peer"] and x["direct_peer"]["username"] == f"demo_{peer}"
    )


@pytest.fixture
async def socket_db(directory, monkeypatch):
    factory, ids = directory
    monkeypatch.setattr(realtime, "get_session_factory", lambda: factory)
    assert not hub.connections
    yield factory, ids
    assert not hub.connections


async def test_socket_rejects_unauthenticated_and_untrusted(socket_db):
    async with client() as a:
        async with connect(a) as (_, out):
            assert (await event(out, "websocket.close"))["code"] == 1008
        await login(a, "alice")
        async with connect(a, origin="https://unknown.example") as (_, out):
            assert (await event(out, "websocket.close"))["code"] == 1008


async def test_live_send_receipts_and_nonmember_isolation(socket_db):
    factory, ids = socket_db
    async with client() as a, client() as b, client() as c:
        await login(a, "alice")
        await login(b, "bob")
        await login(c, "charlie")
        cid = await direct(a, "bob")
        async with connect(a) as (_, ao), connect(b) as (bi, bo), connect(c) as (ci, co):
            await ready(ao)
            await ready(bo)
            await ready(co)
            response = await a.post(
                f"/api/conversations/{cid}/messages",
                json={"body": "Live fixture", "client_message_id": "live-test-001"},
            )
            assert response.status_code == 201
            msg = response.json()
            assert (await event(bo, "message.new"))["id"] == msg["id"]
            assert (await event(ao, "message.new"))["id"] == msg["id"]
            await emit(ci, "typing.start", {"conversation_id": cid})
            await event(co, "error")
            await emit(
                bi, "message.delivered", {"conversation_id": cid, "message_ids": [msg["id"]]}
            )
            assert (await event(ao, "receipt.updated"))["message_status"] == "delivered"
            await emit(bi, "message.read", {"conversation_id": cid, "message_ids": [msg["id"]]})
            assert (await event(ao, "receipt.updated"))["message_status"] == "read"
            assert (await a.get(f"/api/conversations/{cid}/messages")).json()["messages"][-1][
                "status"
            ] == "read"
            async with factory() as db:
                receipt = await db.get(MessageReceipt, (msg["id"], ids["demo_bob"]))
                assert receipt.read_at >= receipt.delivered_at
            response = await b.post(
                f"/api/conversations/{cid}/receipts",
                json={"message_ids": [msg["id"]], "status": "delivered"},
            )
            assert response.json() == {"updated_ids": []}


async def test_typing_presence_multiple_devices_and_revocation(socket_db):
    async with client() as a, client() as b, client() as b2:
        await login(a, "alice")
        await login(b, "bob")
        await login(b2, "bob")
        cid = await direct(a, "bob")
        async with connect(a) as (ai, ao):
            await ready(ao)
            async with connect(b) as (bi, bo):
                await ready(bo)
                assert (await event(ao, "presence.updated"))["online"] is True
                async with connect(b2) as (_, b2o):
                    await ready(b2o)
                    await emit(bi, "typing.start", {"conversation_id": cid})
                    assert (await event(ao, "typing.updated"))["typing"] is True
                    await emit(bi, "typing.stop", {"conversation_id": cid})
                    assert (await event(ao, "typing.updated"))["typing"] is False
                    await b.post("/api/auth/logout")
                    await emit(bi, "ping", {})
                    assert (await event(bo, "websocket.close"))["code"] == 1008
                # Last remaining device is now disconnected.
            assert (await event(ao, "presence.updated"))["online"] is False
            await emit(ai, "ping", {})
            await event(ao, "pong")


async def test_socket_send_idempotency_and_receipt_authorization(socket_db):
    async with client() as a, client() as b, client() as c:
        await login(a, "alice")
        await login(b, "bob")
        await login(c, "charlie")
        cid = await direct(a, "bob")
        async with connect(a) as (ai, ao):
            await ready(ao)
            payload = {
                "conversation_id": cid,
                "body": "Socket send",
                "client_message_id": "socket-send-01",
            }
            await emit(ai, "message.send", payload)
            first = await event(ao, "message.ack")
            await emit(ai, "message.send", payload)
            assert (await event(ao, "message.ack"))["id"] == first["id"]
            assert (
                await c.post(
                    f"/api/conversations/{cid}/receipts",
                    json={"message_ids": [first["id"]], "status": "read"},
                )
            ).status_code == 404
            assert (
                await a.post(
                    f"/api/conversations/{cid}/receipts",
                    json={"message_ids": [first["id"]], "status": "read"},
                )
            ).json() == {"updated_ids": []}
            assert (
                await b.post(
                    f"/api/conversations/{cid}/receipts",
                    json={"message_ids": [first["id"]], "status": "read"},
                )
            ).json() == {"updated_ids": [first["id"]]}
            assert (await event(ao, "receipt.updated"))["message_status"] == "read"


async def test_pending_recovery_and_group_aggregate(socket_db):
    async with client() as a, client() as b, client() as c, client() as d:
        await login(a, "alice")
        await login(b, "bob")
        await login(c, "charlie")
        await login(d, "dana")
        group = next(x for x in (await a.get("/api/conversations")).json() if x["type"] == "group")
        cid = group["id"]
        msg = (
            await a.post(
                f"/api/conversations/{cid}/messages",
                json={
                    "body": "Offline recovery fixture",
                    "client_message_id": "group-recovery-001",
                },
            )
        ).json()
        mid = msg["id"]
        assert [
            m["id"] for m in (await b.get(f"/api/messages/pending?after_id={mid - 1}")).json()
        ] == [mid]
        assert (await b.get(f"/api/messages/pending?after_id={mid}")).json() == []
        for recipient in (b, c, d):
            response = await recipient.post(
                f"/api/conversations/{cid}/receipts", json={"message_ids": [mid], "status": "read"}
            )
            assert response.json() == {"updated_ids": [mid]}
            assert (await recipient.get(f"/api/messages/pending?after_id={mid - 1}")).json() == []
            current = (await a.get(f"/api/conversations/{cid}/messages")).json()["messages"][-1]
            assert current["status"] == ("read" if recipient is d else "sent")


async def test_socket_rejects_binary_and_oversize(socket_db):
    async with client() as a:
        await login(a, "alice")
        async with connect(a) as (inbox, out):
            await ready(out)
            await inbox.put({"type": "websocket.receive", "bytes": b"binary"})
            assert (await event(out, "websocket.close"))["code"] == 1003
        async with connect(a) as (inbox, out):
            await ready(out)
            await inbox.put({"type": "websocket.receive", "text": "x" * 16001})
            assert (await event(out, "websocket.close"))["code"] == 1009


async def test_ticket_connection_replay_and_revocation(socket_db):
    async with client() as a:
        assert (await a.post("/api/realtime/ticket")).status_code == 401
        await login(a, "alice")
        response = await a.post("/api/realtime/ticket")
        assert response.status_code == 200
        assert response.headers["cache-control"] == "no-store"
        token = response.json()["ticket"]
        async with connect(a, ticket=token) as (_, out):
            assert (await event(out, "websocket.accept"))["subprotocol"] == "pingnal.v1"
            await event(out, "connection.ready")
        async with connect(a, ticket=token) as (_, out):
            assert (await event(out, "websocket.close"))["code"] == 1008
        token = (await a.post("/api/realtime/ticket")).json()["ticket"]
        await a.post("/api/auth/logout")
        async with connect(a, ticket=token) as (_, out):
            assert (await event(out, "websocket.close"))["code"] == 1008


def test_ticket_expiry_and_origin(monkeypatch):
    from app.services import socket_tickets

    monkeypatch.setattr(socket_tickets, "_tickets", {})
    monkeypatch.setattr(socket_tickets, "monotonic", lambda: 10)
    ticket = socket_tickets.issue("hash", "https://frontend.example")
    assert socket_tickets.consume(ticket, "https://other.example") is None
    ticket = socket_tickets.issue("hash", "https://frontend.example")
    monkeypatch.setattr(socket_tickets, "monotonic", lambda: 41)
    assert socket_tickets.consume(ticket, "https://frontend.example") is None

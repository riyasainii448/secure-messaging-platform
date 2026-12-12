# ruff: noqa: F811
"""Group API, membership lifecycle and socket invalidations on migrated SQLite."""

import asyncio

import pytest
from sqlalchemy import select
from test_directory import client, directory, login, migrated  # noqa: F401
from test_realtime import connect, emit, event, ready, socket_db  # noqa: F401

from app.models import ConversationMember, User


async def create(a, members, name="Project group"):
    response = await a.post("/api/conversations/groups", json={"name": name, "member_ids": members})
    assert response.status_code == 201, response.text
    return response.json()


async def send(a, cid, body, key):
    response = await a.post(
        f"/api/conversations/{cid}/messages", json={"body": body, "client_message_id": key}
    )
    assert response.status_code == 201, response.text
    return response.json()


async def test_create_roster_and_member_permissions(directory):
    _, ids = directory
    async with client() as a, client() as b, client() as c:
        await login(a, "alice")
        await login(b, "bob")
        await login(c, "charlie")
        group = await create(a, [ids["demo_bob"]], "  Build club  ")
        cid = group["id"]
        assert (
            group["name"] == "Build club"
            and group["member_count"] == 2
            and group["type"] == "group"
        )
        roster = (await b.get(f"/api/conversations/{cid}/members")).json()
        assert {m["user"]["id"]: m["role"] for m in roster} == {
            ids["demo_alice"]: "admin",
            ids["demo_bob"]: "member",
        }
        assert all("phone_number" not in m["user"] for m in roster)
        assert (await c.get(f"/api/conversations/{cid}/members")).status_code == 404
        assert (await c.get(f"/api/conversations/{cid}")).status_code == 404
        assert (
            await b.patch(f"/api/conversations/{cid}", json={"name": "Bad rename"})
        ).status_code == 403
        assert (
            await b.post(f"/api/conversations/{cid}/members", json={"user_id": ids["demo_charlie"]})
        ).status_code == 403
        assert (
            await b.patch(
                f"/api/conversations/{cid}/members/{ids['demo_bob']}", json={"role": "admin"}
            )
        ).status_code == 403
        assert (
            await b.delete(f"/api/conversations/{cid}/members/{ids['demo_alice']}")
        ).status_code == 403
        assert (await a.patch(f"/api/conversations/{cid}", json={"name": "Renamed"})).json()[
            "name"
        ] == "Renamed"


@pytest.mark.parametrize(
    "payload,status",
    [
        ({"name": " ", "member_ids": [2]}, 422),
        ({"name": "bad\nname", "member_ids": [2]}, 422),
        ({"name": "x", "member_ids": []}, 422),
        ({"name": "x", "member_ids": [2, 2]}, 422),
        ({"name": "x", "member_ids": [999999]}, 404),
        ({"name": "x", "member_ids": [1]}, 400),
        ({"name": "x", "member_ids": [True]}, 422),
        ({"name": "x", "member_ids": list(range(2, 52))}, 422),
    ],
)
async def test_create_validation(directory, payload, status):
    async with client() as a:
        await login(a, "alice")
        assert (await a.post("/api/conversations/groups", json=payload)).status_code == status


async def test_add_remove_rejoin_and_historical_boundary(directory):
    _, ids = directory
    async with client() as a, client() as b, client() as c:
        await login(a, "alice")
        await login(b, "bob")
        await login(c, "charlie")
        cid = (await create(a, [ids["demo_bob"]]))["id"]
        old = await send(a, cid, "before Charlie joined", "group-old-001")
        assert (
            await a.post(f"/api/conversations/{cid}/members", json={"user_id": ids["demo_charlie"]})
        ).status_code == 200
        assert (
            await a.post(f"/api/conversations/{cid}/members", json={"user_id": ids["demo_charlie"]})
        ).status_code == 409
        assert (await c.get(f"/api/conversations/{cid}/messages")).json()["messages"] == []
        new = await send(a, cid, "after Charlie joined", "group-new-001")
        assert (await c.get(f"/api/conversations/{cid}/messages")).json()["messages"] == [new]
        assert (
            await a.delete(f"/api/conversations/{cid}/members/{ids['demo_charlie']}")
        ).status_code == 204
        assert (await c.get(f"/api/conversations/{cid}/messages")).status_code == 404
        assert (
            await c.post(
                f"/api/conversations/{cid}/messages",
                json={"body": "not permitted", "client_message_id": "blocked-001"},
            )
        ).status_code == 404
        assert (
            await c.post(
                f"/api/conversations/{cid}/receipts",
                json={"message_ids": [new["id"]], "status": "read"},
            )
        ).status_code == 404
        missed = await send(a, cid, "while away", "group-away-001")
        assert (
            await a.post(f"/api/conversations/{cid}/members", json={"user_id": ids["demo_charlie"]})
        ).status_code == 200
        assert (await c.get(f"/api/conversations/{cid}/messages")).json()["messages"] == []
        newest = await send(a, cid, "after rejoining", "group-return-001")
        assert (await c.get(f"/api/conversations/{cid}/messages")).json()["messages"] == [newest]
        assert [
            m["id"] for m in (await b.get(f"/api/conversations/{cid}/messages")).json()["messages"]
        ] == [old["id"], new["id"], missed["id"], newest["id"]]


async def test_final_admin_transfer_and_leave(directory):
    _, ids = directory
    async with client() as a, client() as b:
        await login(a, "alice")
        await login(b, "bob")
        cid = (await create(a, [ids["demo_bob"]]))["id"]
        aid, bid = ids["demo_alice"], ids["demo_bob"]
        assert (await a.delete(f"/api/conversations/{cid}/members/{aid}")).status_code == 409
        assert (
            await a.patch(f"/api/conversations/{cid}/members/{aid}", json={"role": "member"})
        ).status_code == 409
        assert (
            await a.patch(f"/api/conversations/{cid}/members/{bid}", json={"role": "admin"})
        ).status_code == 200
        assert (await a.delete(f"/api/conversations/{cid}/members/{aid}")).status_code == 204
        assert (await a.get(f"/api/conversations/{cid}")).status_code == 404
        assert (
            await b.patch(f"/api/conversations/{cid}", json={"name": "New owner"})
        ).status_code == 200
        assert (await b.delete(f"/api/conversations/{cid}/members/{bid}")).status_code == 204
        assert (await b.get(f"/api/conversations/{cid}")).status_code == 404


async def test_concurrent_admin_demotion_preserves_one(directory):
    factory, ids = directory
    async with client() as a, client() as b:
        await login(a, "alice")
        await login(b, "bob")
        aid, bid = ids["demo_alice"], ids["demo_bob"]
        cid = (await create(a, [bid]))["id"]
        await a.patch(f"/api/conversations/{cid}/members/{bid}", json={"role": "admin"})
        results = await asyncio.gather(
            a.patch(f"/api/conversations/{cid}/members/{aid}", json={"role": "member"}),
            b.patch(f"/api/conversations/{cid}/members/{bid}", json={"role": "member"}),
        )
        assert sorted(r.status_code for r in results) == [200, 409]
        async with factory() as db:
            assert (
                len(
                    (
                        await db.scalars(
                            select(ConversationMember).where(
                                ConversationMember.conversation_id == cid,
                                ConversationMember.role == "admin",
                                ConversationMember.left_at.is_(None),
                            )
                        )
                    ).all()
                )
                == 1
            )


async def test_group_capacity(directory):
    factory, _ids = directory
    async with factory.begin() as db:
        people = [User(username=f"capacity_{i}", display_name=f"Capacity {i}") for i in range(50)]
        db.add_all(people)
        await db.flush()
        people_ids = [p.id for p in people]
    async with client() as a:
        await login(a, "alice")
        cid = (await create(a, people_ids[:49]))["id"]
        assert (
            await a.post(f"/api/conversations/{cid}/members", json={"user_id": people_ids[49]})
        ).status_code == 409
        assert len((await a.get(f"/api/conversations/{cid}/members")).json()) == 50


async def test_group_realtime_creation_and_removal(socket_db):
    _, ids = socket_db
    async with client() as a, client() as b, client() as c:
        await login(a, "alice")
        await login(b, "bob")
        await login(c, "charlie")
        async with connect(a) as (_, ao), connect(b) as (bi, bo), connect(c) as (_, co):
            await ready(ao)
            await ready(bo)
            await ready(co)
            cid = (await create(a, [ids["demo_bob"]]))["id"]
            assert await event(bo, "group.updated") == {"conversation_id": cid, "active": True}
            new = await send(a, cid, "Group message", "group-live-001")
            assert (await event(bo, "message.new"))["id"] == new["id"]
            assert (
                await a.delete(f"/api/conversations/{cid}/members/{ids['demo_bob']}")
            ).status_code == 204
            assert await event(bo, "group.updated") == {"conversation_id": cid, "active": False}
            await send(a, cid, "private after removal", "group-live-002")
            await emit(bi, "typing.start", {"conversation_id": cid})
            await event(bo, "error")
            with pytest.raises(asyncio.TimeoutError):
                await asyncio.wait_for(event(co, "group.updated"), 0.1)


async def test_direct_and_untrusted_mutations_rejected(directory):
    _, ids = directory
    async with client() as a, client() as anon:
        await login(a, "alice")
        cid = next(
            x["id"] for x in (await a.get("/api/conversations")).json() if x["type"] == "direct"
        )
        assert (
            await a.patch(f"/api/conversations/{cid}", json={"name": "not a group"})
        ).status_code == 404
        assert (await a.get(f"/api/conversations/{cid}/members")).status_code == 404
        assert (
            await anon.post(
                "/api/conversations/groups", json={"name": "x", "member_ids": [ids["demo_bob"]]}
            )
        ).status_code == 401
        a.headers["Origin"] = "https://bad.example"
        assert (
            await a.post(
                "/api/conversations/groups", json={"name": "x", "member_ids": [ids["demo_bob"]]}
            )
        ).status_code == 403


async def test_same_millisecond_join_boundary(directory, monkeypatch):
    from app.services import group_service, messaging_service

    _, ids = directory
    monkeypatch.setattr(group_service, "utc_now_ms", lambda: 1800000000000)
    monkeypatch.setattr(messaging_service, "utc_now_ms", lambda: 1800000000000)
    async with client() as a, client() as c:
        await login(a, "alice")
        await login(c, "charlie")
        cid = (await create(a, [ids["demo_bob"]]))["id"]
        old = await send(a, cid, "old same tick", "same-tick-old")
        assert (
            await a.post(f"/api/conversations/{cid}/members", json={"user_id": ids["demo_charlie"]})
        ).status_code == 200
        new = await send(a, cid, "new same tick", "same-tick-new")
        assert new["created_at"] > old["created_at"]
        assert (await c.get(f"/api/conversations/{cid}/messages")).json()["messages"] == [new]

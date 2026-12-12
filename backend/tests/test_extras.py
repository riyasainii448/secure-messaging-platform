# ruff: noqa: F811
"""Profile and emoji reaction persistence, visibility, and realtime tests."""

import asyncio

import pytest
from test_directory import client, directory, login, migrated  # noqa: F401
from test_realtime import connect, event, ready, socket_db  # noqa: F401


async def direct(a, peer):
    return next(
        x["id"]
        for x in (await a.get("/api/conversations")).json()
        if x["direct_peer"] and x["direct_peer"]["username"] == f"demo_{peer}"
    )


async def message(a, cid, key="reaction-fixture"):
    r = await a.post(
        f"/api/conversations/{cid}/messages",
        json={"client_message_id": key, "body": "Reaction fixture"},
    )
    assert r.status_code == 201, r.text
    return r.json()["id"]


async def react(a, mid, emoji):
    return await a.patch(f"/api/messages/{mid}/reaction", json={"emoji": emoji})


async def test_profile_persists_and_public_directory_updates(directory):
    async with client() as a, client() as b:
        await login(a, "alice")
        await login(b, "bob")
        initial = (await a.get("/api/auth/me")).json()
        response = await a.patch(
            "/api/users/me",
            json={"display_name": "  Alice Updated  ", "avatar_url": "/avatars/avatar-3.svg"},
        )
        assert response.status_code == 200, response.text
        data = response.json()
        assert (
            data["display_name"] == "Alice Updated"
            and data["avatar_url"] == "/avatars/avatar-3.svg"
        )
        assert data["username"] == initial["username"] and data["id"] == initial["id"]
        assert (await a.get("/api/auth/me")).json() == data
        result = (await b.get("/api/users/search?q=Alice%20Updated")).json()
        assert (
            len(result) == 1
            and result[0]["display_name"] == "Alice Updated"
            and "phone_number" not in result[0]
        )
        cid = await direct(b, "alice")
        assert (await b.get(f"/api/conversations/{cid}")).json()["direct_peer"][
            "display_name"
        ] == "Alice Updated"
        assert (
            await a.patch(
                "/api/users/me", json={"display_name": "Alice Updated", "avatar_url": None}
            )
        ).json()["avatar_url"] is None


@pytest.mark.parametrize(
    "payload",
    [
        {"display_name": " "},
        {"display_name": "bad\nname"},
        {"display_name": "x" * 101},
        {"display_name": "ok", "avatar_url": "https://external.example/photo.jpg"},
        {"display_name": "ok", "avatar_url": "/avatars/avatar-99.svg"},
        {"display_name": "ok", "username": "changed"},
    ],
)
async def test_invalid_profile_update(directory, payload):
    async with client() as a:
        await login(a, "alice")
        assert (await a.patch("/api/users/me", json=payload)).status_code == 422


async def test_reaction_replace_toggle_persist_and_auth(directory):
    _, ids = directory
    async with client() as a, client() as b, client() as c, client() as anon:
        await login(a, "alice")
        await login(b, "bob")
        await login(c, "charlie")
        cid = await direct(a, "bob")
        mid = await message(a, cid)
        assert (await react(c, mid, "👍")).status_code == 404
        assert (await react(anon, mid, "👍")).status_code == 401
        assert (await react(b, mid, "bad emoji")).status_code == 422
        assert (await react(b, 999999, "👍")).status_code == 404
        first = (await react(b, mid, "👍")).json()
        assert first["reactions"] == [{"user_id": ids["demo_bob"], "emoji": "👍"}]
        assert (await react(b, mid, "👍")).json() == first
        changed = (await react(b, mid, "❤️")).json()
        assert changed["reactions"] == [{"user_id": ids["demo_bob"], "emoji": "❤️"}]
        assert (await a.get(f"/api/conversations/{cid}/messages")).json()["messages"][-1][
            "reactions"
        ] == changed["reactions"]
        assert (await react(b, mid, None)).json()["reactions"] == []
        assert (await react(b, mid, None)).json()["reactions"] == []
        b.headers["Origin"] = "https://bad.example"
        assert (await react(b, mid, "👍")).status_code == 403


async def test_concurrent_reactions_and_group_join_boundary(directory):
    _, ids = directory
    async with client() as a, client() as b, client() as c:
        await login(a, "alice")
        await login(b, "bob")
        await login(c, "charlie")
        cid = (
            await a.post(
                "/api/conversations/groups",
                json={"name": "Reaction group", "member_ids": [ids["demo_bob"]]},
            )
        ).json()["id"]
        mid = await message(a, cid)
        responses = await asyncio.gather(react(a, mid, "😂"), react(b, mid, "😂"))
        assert all(x.status_code == 200 for x in responses)
        history = (await a.get(f"/api/conversations/{cid}/messages")).json()["messages"]
        assert len(history[-1]["reactions"]) == 2
        await a.post(f"/api/conversations/{cid}/members", json={"user_id": ids["demo_charlie"]})
        assert (await react(c, mid, "👍")).status_code == 404
        await a.delete(f"/api/conversations/{cid}/members/{ids['demo_bob']}")
        assert (await react(b, mid, None)).status_code == 404


async def test_realtime_profile_and_reaction_updates(socket_db):
    _, ids = socket_db
    async with client() as a, client() as b:
        await login(a, "alice")
        await login(b, "bob")
        cid = await direct(a, "bob")
        async with connect(a) as (_, ao), connect(b) as (_, bo):
            await ready(ao)
            await ready(bo)
            mid = await message(a, cid)
            await event(bo, "message.new")
            await react(b, mid, "🙏")
            update = await event(ao, "reaction.updated")
            assert update["message_id"] == mid and update["reactions"] == [
                {"user_id": ids["demo_bob"], "emoji": "🙏"}
            ]
            assert (
                await b.patch(
                    "/api/users/me", json={"display_name": "Bob Updated", "avatar_url": None}
                )
            ).status_code == 200
            assert (await event(ao, "profile.updated"))["user_id"] == ids["demo_bob"]


async def test_profile_requires_session_and_origin(directory):
    async with client() as a, client() as anon:
        payload = {"display_name": "New"}
        assert (await anon.patch("/api/users/me", json=payload)).status_code == 401
        await login(a, "alice")
        a.headers["Origin"] = "https://bad.example"
        assert (await a.patch("/api/users/me", json=payload)).status_code == 403

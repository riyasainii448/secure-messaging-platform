# ruff: noqa: F811
"""Private self-chat creation and access tests."""

from test_directory import client, directory, login, migrated  # noqa: F401


async def test_note_to_self_is_private_and_persistent(directory):
    _, ids = directory
    async with client() as a, client() as b:
        await login(a, "alice")
        await login(b, "bob")
        result = await a.post("/api/conversations/self")
        assert result.status_code == 201
        note = result.json()
        cid = note["id"]
        assert note["is_self"] and note["name"] == "Note to Self"
        assert note["member_count"] == 1 and note["direct_peer"] is None
        again = await a.post("/api/conversations/self")
        assert again.status_code == 200 and again.json()["id"] == cid
        assert (await b.get(f"/api/conversations/{cid}")).status_code == 404
        assert (await b.get(f"/api/conversations/{cid}/messages")).status_code == 404
        assert (
            await b.post(
                f"/api/conversations/{cid}/messages",
                json={"body": "no", "client_message_id": "blocked-note"},
            )
        ).status_code == 404
        response = await a.post(
            f"/api/conversations/{cid}/messages",
            json={"body": "My private note", "client_message_id": "private-note-001"},
        )
        assert response.status_code == 201
        data = (await a.get(f"/api/conversations/{cid}/messages")).json()
        assert data["messages"][0]["body"] == "My private note"
        search = (await a.get("/api/conversations", params={"q": "Note to Self"})).json()
        assert len(search) == 1 and search[0]["id"] == cid and search[0]["unread_count"] == 0
        assert (await b.get("/api/conversations", params={"q": "Note to Self"})).json() == []
        assert (await b.post("/api/conversations/self")).json()["id"] != cid
        assert (
            await a.post("/api/conversations/direct", json={"contact_user_id": ids["demo_alice"]})
        ).status_code == 400
        assert (
            await a.post(f"/api/conversations/{cid}/members", json={"user_id": ids["demo_bob"]})
        ).status_code in (400, 404)


async def test_self_note_requires_auth(directory):
    async with client() as c:
        assert (await c.post("/api/conversations/self")).status_code == 401

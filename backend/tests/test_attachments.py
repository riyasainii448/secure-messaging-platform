# ruff: noqa: F811
"""Authenticated file delivery, persistence and history boundaries."""

import json
from urllib.parse import quote

import pytest
from test_directory import client, directory, login, migrated  # noqa: F401
from test_messaging import chat
from test_realtime import connect, event, ready, socket_db  # noqa: F401


async def upload(c, cid, name="notes.txt", content=b"Hello file", key="file-test-001"):
    metadata = quote(
        json.dumps(
            {"filename": name, "client_message_id": key, "caption": "", "reply_to_id": None}
        ),
        safe="",
    )
    return await c.post(
        f"/api/conversations/{cid}/attachments",
        content=content,
        headers={"Content-Type": "application/octet-stream", "X-Attachment-Metadata": metadata},
    )


async def test_attachment_live_download_retry_and_persistence(socket_db):
    async with client() as a, client() as b, client() as c:
        await login(a, "alice")
        await login(b, "bob")
        await login(c, "charlie")
        cid = (await chat(a, "bob"))["id"]
        async with connect(b) as (_, bo):
            await ready(bo)
            response = await upload(a, cid)
            assert response.status_code == 201, response.text
            msg = response.json()
            assert (await event(bo, "message.new"))["attachment"] == msg["attachment"]
            assert msg["attachment"]["filename"] == "notes.txt"
            assert "content" not in msg["attachment"]
            url = f"/api/conversations/{cid}/attachments/{msg['id']}"
            download = await b.get(url)
            assert download.content == b"Hello file"
            assert download.headers["content-disposition"].startswith("attachment")
            assert (await c.get(url)).status_code == 404
            assert (await upload(a, cid)).status_code == 200
            assert (await upload(a, cid, content=b"changed")).status_code == 409
            assert (await b.get(f"/api/conversations/{cid}/messages")).json()["messages"][-1][
                "attachment"
            ] == msg["attachment"]
            assert (await b.get("/api/messages/pending")).json()[-1]["attachment"] == msg[
                "attachment"
            ]


@pytest.mark.parametrize(
    "name,content,status",
    [
        ("evil.html", b"<html>", 415),
        ("fake.png", b"not image", 415),
        ("../notes.txt", b"hi", 422),
        ("empty.txt", b"", 422),
        ("big.txt", b"x" * (5 * 1024 * 1024 + 1), 413),
    ],
    ids=["html", "spoofed-image", "path-traversal", "empty", "oversize"],
)
async def test_reject_unsafe_uploads(directory, name, content, status):
    async with client() as a:
        await login(a, "alice")
        cid = (await chat(a, "bob"))["id"]
        assert (await upload(a, cid, name, content)).status_code == status


async def test_group_attachment_cannot_be_downloaded_after_removal_or_prejoin(directory):
    _, ids = directory
    async with client() as a, client() as b, client() as c:
        await login(a, "alice")
        await login(b, "bob")
        await login(c, "charlie")
        group = (
            await a.post(
                "/api/conversations/groups", json={"name": "Files", "member_ids": [ids["demo_bob"]]}
            )
        ).json()
        cid = group["id"]
        msg = (await upload(a, cid)).json()
        url = f"/api/conversations/{cid}/attachments/{msg['id']}"
        assert (await b.get(url)).status_code == 200
        assert (
            await a.post(f"/api/conversations/{cid}/members", json={"user_id": ids["demo_charlie"]})
        ).status_code == 200
        assert (await c.get(url)).status_code == 404
        assert (
            await a.delete(f"/api/conversations/{cid}/members/{ids['demo_bob']}")
        ).status_code == 204
        assert (await b.get(url)).status_code == 404

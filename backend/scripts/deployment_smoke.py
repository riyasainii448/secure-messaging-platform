"""Local-only smoke test for the Compose gateway and durable volume (disposable CI data)."""

import argparse
import time

import httpx
from websockets.sync.client import connect

BASE = "http://localhost:8080"
ORIGIN = BASE
BODY = "Compose smoke: durable message"
KEY = "compose-smoke-message-001"


def wait_ready(client):
    for _ in range(60):
        try:
            if client.get("/health").status_code == 200 and client.get("/").status_code == 200:
                return
        except httpx.HTTPError:
            pass
        time.sleep(2)
    raise RuntimeError("Compose gateway did not become ready")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--verify", action="store_true", help="Require the message after restart")
    args = parser.parse_args()
    with httpx.Client(
        base_url=BASE, headers={"Origin": ORIGIN}, timeout=5, trust_env=False
    ) as client:
        wait_ready(client)
        login = client.post("/api/auth/login", json={"username": "demo_alice", "otp": "123456"})
        login.raise_for_status()
        token = client.cookies.get("smp_session")
        assert token
        rows = client.get("/api/conversations").json()
        cid = next(
            row["id"]
            for row in rows
            if row["direct_peer"] and row["direct_peer"]["username"] == "demo_bob"
        )
        if not args.verify:
            response = client.post(
                f"/api/conversations/{cid}/messages", json={"client_message_id": KEY, "body": BODY}
            )
            assert response.status_code in (200, 201), response.text
        history = client.get(f"/api/conversations/{cid}/messages").json()["messages"]
        assert len([m for m in history if m["client_message_id"] == KEY and m["body"] == BODY]) == 1
        with connect(
            "ws://localhost:8080/ws",
            origin=ORIGIN,
            additional_headers={"Cookie": f"smp_session={token}"},
            proxy=None,
            open_timeout=10,
        ) as ws:
            import json

            assert json.loads(ws.recv(timeout=5))["type"] == "connection.ready"
            ws.send('{"type":"ping"}')
            assert json.loads(ws.recv(timeout=5))["type"] == "pong"
        print("Compose gateway, auth, SQLite history and WebSocket passed.")


if __name__ == "__main__":
    main()

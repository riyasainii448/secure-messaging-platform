"""Run the existing production build and API locally, then stop only our processes."""

import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import httpx

BACKEND = Path(__file__).resolve().parents[1]
FRONTEND = BACKEND.parent / "frontend"


def require_free_port(port: int) -> None:
    with socket.socket() as listener:
        try:
            listener.bind(("127.0.0.1", port))
        except OSError as exc:
            raise RuntimeError(
                f"Port {port} is occupied; no existing process was stopped."
            ) from exc


def wait_until_ready(client, url, process, timeout=60):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError(f"Process exited before readiness: {url}")
        try:
            response = client.get(url)
            if response.status_code == 200:
                return response
        except httpx.RequestError:
            pass
        time.sleep(0.5)
    raise RuntimeError(f"Timed out waiting for {url}")


def main() -> None:
    require_free_port(3000)
    require_free_port(8000)
    node = shutil.which("node")
    if not node:
        raise RuntimeError("Node.js is unavailable")
    env = os.environ.copy()
    env.update(
        {
            "NEXT_TELEMETRY_DISABLED": "1",
            "NEXT_PUBLIC_API_BASE": "http://localhost:8000/api",
            "DATABASE_URL": "sqlite+aiosqlite:///./data/app.sqlite3",
            "ALLOWED_ORIGINS": '["http://localhost:3000"]',
            "TEST_BASE_URL": "http://localhost:3000",
        }
    )
    processes = []
    creationflags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
    with tempfile.TemporaryDirectory(prefix="smp-smoke-") as directory:
        logs = [Path(directory) / "backend.log", Path(directory) / "frontend.log"]
        try:
            commands = [
                (
                    [
                        sys.executable,
                        "-m",
                        "uvicorn",
                        "app.main:app",
                        "--host",
                        "127.0.0.1",
                        "--port",
                        "8000",
                    ],
                    BACKEND,
                ),
                (
                    [
                        node,
                        str(FRONTEND / "node_modules/next/dist/bin/next"),
                        "start",
                        "--hostname",
                        "127.0.0.1",
                        "--port",
                        "3000",
                    ],
                    FRONTEND,
                ),
            ]
            for (args, cwd), path in zip(commands, logs):
                with path.open("wb") as output:
                    processes.append(
                        subprocess.Popen(
                            args,
                            cwd=cwd,
                            env=env,
                            stdout=output,
                            stderr=subprocess.STDOUT,
                            creationflags=creationflags,
                        )
                    )
            with httpx.Client(timeout=5, trust_env=False) as client:
                health = wait_until_ready(client, "http://127.0.0.1:8000/health", processes[0])
                assert health.json() == {
                    "status": "ok",
                    "database": "ready",
                    "schema_revision": "0001",
                }
                page = wait_until_ready(client, "http://127.0.0.1:3000", processes[1])
                assert "Secure Messaging Platform" in page.text
                cors = client.get(
                    "http://127.0.0.1:8000/health", headers={"Origin": "http://localhost:3000"}
                )
                assert cors.headers.get("access-control-allow-origin") == "http://localhost:3000"
                assert client.get("http://127.0.0.1:8000/openapi.json").status_code == 200
                print(
                    "Live API, database readiness, CORS, OpenAPI and Next.js HTML verified.",
                    flush=True,
                )
            subprocess.run(
                [
                    node,
                    str(FRONTEND / "node_modules/@playwright/test/cli.js"),
                    "test",
                    "tests/foundation.spec.ts",
                    "--workers=1",
                    "--reporter=line",
                ],
                cwd=FRONTEND,
                env=env,
                check=True,
                timeout=120,
            )
        except Exception:
            for path in logs:
                if path.exists():
                    print(
                        f"{path.name}: {path.read_text(encoding='utf-8', errors='replace')[-2500:]}"
                    )
            raise
        finally:
            for process in reversed(processes):
                if process.poll() is None:
                    process.terminate()
                    try:
                        process.wait(timeout=10)
                    except subprocess.TimeoutExpired:
                        process.kill()
                        process.wait(timeout=10)
            print("Stopped both project-owned server processes.", flush=True)


if __name__ == "__main__":
    main()

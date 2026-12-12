"""Run all auth UI tests against an isolated, migrated and seeded SQLite database."""

import os
import shutil
import subprocess
import sys
import tempfile
import time
from pathlib import Path

import httpx

from scripts.foundation_smoke import BACKEND, FRONTEND, require_free_port, wait_until_ready


def main() -> None:
    frontend_port = int(os.environ.get("TEST_FRONTEND_PORT", "3000"))
    backend_port = int(os.environ.get("TEST_BACKEND_PORT", "8000"))
    require_free_port(frontend_port)
    require_free_port(backend_port)
    node = shutil.which("node")
    if not node:
        raise RuntimeError("Node.js is unavailable")
    env = os.environ.copy()
    env.update(
        {
            "APP_ENV": "test",
            "DEMO_OTP": "123456",
            "NEXT_TELEMETRY_DISABLED": "1",
            "NEXT_PUBLIC_API_BASE": f"http://localhost:{backend_port}/api",
            "ALLOWED_ORIGINS": f'["http://localhost:{frontend_port}"]',
            "TEST_BASE_URL": f"http://localhost:{frontend_port}",
            "TEST_AUTH_LIVE": "1",
            "TEST_AUTH_ISOLATED_DB": "1",
            "TEST_DEMO_OTP": "123456",
        }
    )
    processes = []
    creationflags = subprocess.CREATE_NO_WINDOW if os.name == "nt" else 0
    with tempfile.TemporaryDirectory(
        prefix="smp-auth-ui-", ignore_cleanup_errors=True
    ) as directory:
        temporary = Path(directory)
        env["DATABASE_URL"] = f"sqlite+aiosqlite:///{(temporary / 'auth.sqlite3').as_posix()}"
        for args in (["-m", "alembic", "upgrade", "head"], ["-m", "scripts.seed_demo"]):
            subprocess.run([sys.executable, *args], cwd=BACKEND, env=env, check=True)
        logs = [temporary / "backend.log", temporary / "frontend.log"]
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
                    str(backend_port),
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
                    str(frontend_port),
                ],
                FRONTEND,
            ),
        ]
        try:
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
                health = wait_until_ready(client, f"http://127.0.0.1:{backend_port}/health", processes[0])
                assert health.json()["database"] == "ready"
                wait_until_ready(client, f"http://127.0.0.1:{frontend_port}", processes[1])
            subprocess.run(
                [
                    node,
                    str(FRONTEND / "node_modules/@playwright/test/cli.js"),
                    "test",
                    "--workers=1",
                    "--reporter=line",
                ],
                cwd=FRONTEND,
                env=env,
                check=True,
                timeout=600,
            )
        except Exception:
            for path in logs:
                if path.exists():
                    encoding = sys.stdout.encoding or "utf-8"
                    excerpt = path.read_text(encoding="utf-8", errors="replace")[-4000:]
                    print(
                        f"{path.name}: {excerpt}".encode(encoding, errors="replace").decode(
                            encoding
                        )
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
            # Windows may briefly hold disposable SQLite file handles after child exit.
            if os.name == "nt":
                time.sleep(2)
    if Path(directory).exists():
        print(
            "Warning: temporary test directory cleanup was deferred; no project data was changed."
        )


if __name__ == "__main__":
    main()

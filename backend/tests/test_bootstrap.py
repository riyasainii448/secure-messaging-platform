"""Verify deployment bootstrap never overwrites an existing database."""

import os
import sqlite3
import subprocess
import sys
from pathlib import Path

BACKEND = Path(__file__).resolve().parents[1]


def test_bootstrap_seed_and_restart(tmp_path):
    db_path = tmp_path / "bootstrap.sqlite3"
    env = os.environ.copy()
    env.update(
        {
            "DATABASE_URL": f"sqlite+aiosqlite:///{db_path.as_posix()}",
            "APP_ENV": "test",
            "SEED_DEMO": "1",
        }
    )
    for i in range(2):
        subprocess.run(
            [sys.executable, "-m", "scripts.bootstrap"],
            cwd=BACKEND,
            env=env,
            check=True,
            timeout=30,
        )
        with sqlite3.connect(db_path) as db:
            assert db.execute("SELECT version_num FROM alembic_version").fetchone() == ("0002",)
            assert db.execute("SELECT COUNT(*) FROM users").fetchone() == (4,)
            assert db.execute("SELECT COUNT(*) FROM messages").fetchone() == (15,)
            if i == 0:
                db.execute(
                    "UPDATE users SET display_name='Existing Profile' WHERE username='demo_alice'"
                )
            else:
                assert db.execute(
                    "SELECT display_name FROM users WHERE username='demo_alice'"
                ).fetchone() == ("Existing Profile",)
            assert db.execute("PRAGMA integrity_check").fetchone() == ("ok",)


def test_bootstrap_without_demo(tmp_path):
    path = tmp_path / "empty.sqlite3"
    env = os.environ.copy()
    env.update(
        {
            "DATABASE_URL": f"sqlite+aiosqlite:///{path.as_posix()}",
            "APP_ENV": "test",
            "SEED_DEMO": "0",
        }
    )
    subprocess.run(
        [sys.executable, "-m", "scripts.bootstrap"], cwd=BACKEND, env=env, check=True, timeout=30
    )
    with sqlite3.connect(path) as db:
        assert db.execute("SELECT COUNT(*) FROM users").fetchone() == (0,)

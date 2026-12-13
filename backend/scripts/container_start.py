"""Prepare the container data mount, then run as the unprivileged app user."""

import os
import stat
import subprocess
import sys
from pathlib import Path

DATA = Path("/app/data")
UID = GID = 10001


def prepare_volume():
    if os.geteuid() != 0:
        return
    if DATA.is_symlink() or not DATA.is_dir():
        raise RuntimeError("Expected the application data directory")
    os.chown(DATA, UID, GID)
    for name in ("app.sqlite3", "app.sqlite3-wal", "app.sqlite3-shm", "app.sqlite3-journal"):
        path = DATA / name
        try:
            info = path.lstat()
        except FileNotFoundError:
            continue
        if not stat.S_ISREG(info.st_mode):
            raise RuntimeError("Unexpected database file type")
        os.chown(path, UID, GID, follow_symlinks=False)
    os.setgroups([])
    os.setgid(GID)
    os.setuid(UID)


def main():
    prepare_volume()
    subprocess.run([sys.executable, "-m", "scripts.bootstrap"], check=True)
    os.execv(sys.executable, [
        sys.executable, "-m", "uvicorn", "app.main:app", "--host", "0.0.0.0",
        "--port", "8000", "--workers", "1", "--no-access-log",
        "--proxy-headers", "--forwarded-allow-ips", "*", "--ws-max-size", "16384",
    ])


if __name__ == "__main__":
    main()

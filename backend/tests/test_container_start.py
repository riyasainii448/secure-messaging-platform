"""Verify volume setup only targets expected files and drops privileges."""

from scripts import container_start


def test_prepare_volume_drops_privileges(tmp_path, monkeypatch):
    (tmp_path / "app.sqlite3").touch()
    (tmp_path / "unrelated").touch()
    calls = []
    monkeypatch.setattr(container_start, "DATA", tmp_path)
    monkeypatch.setattr(container_start.os, "geteuid", lambda: 0, raising=False)
    monkeypatch.setattr(container_start.os, "chown", lambda p, *_, **kw: calls.append(("chown", p.name)), raising=False)
    monkeypatch.setattr(container_start.os, "setgroups", lambda groups: calls.append(("groups", groups)), raising=False)
    monkeypatch.setattr(container_start.os, "setgid", lambda gid: calls.append(("gid", gid)), raising=False)
    monkeypatch.setattr(container_start.os, "setuid", lambda uid: calls.append(("uid", uid)), raising=False)
    container_start.prepare_volume()
    assert calls == [
        ("chown", tmp_path.name), ("chown", "app.sqlite3"),
        ("groups", []), ("gid", 10001), ("uid", 10001),
    ]

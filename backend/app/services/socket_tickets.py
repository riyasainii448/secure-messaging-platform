"""Single-use, origin-bound credentials for cross-origin WebSocket upgrades."""

import secrets
from time import monotonic

from app.services.auth_service import hash_token, token_hash_if_valid

TTL = 30
MAX_TICKETS = 4096
PROTOCOL = "pingnal.v1"
PREFIX = "ticket."
_tickets: dict[str, tuple[float, str, str]] = {}


def issue(session_hash: str, origin: str) -> str | None:
    now = monotonic()
    for key, (expiry, _, _) in list(_tickets.items()):
        if expiry <= now:
            _tickets.pop(key, None)
    if len(_tickets) >= MAX_TICKETS:
        return None
    ticket = secrets.token_urlsafe(32)
    _tickets[hash_token(ticket)] = (now + TTL, session_hash, origin)
    return ticket


def consume(ticket: str, origin: str) -> str | None:
    digest = token_hash_if_valid(ticket)
    if digest is None:
        return None
    item = _tickets.pop(digest, None)
    if item is None:
        return None
    expiry, session_hash, expected_origin = item
    if expiry <= monotonic() or expected_origin != origin:
        return None
    return session_hash

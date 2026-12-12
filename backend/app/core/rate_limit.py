"""Bounded, process-local throttle for the assignment's mock verification."""

from collections import deque
from functools import lru_cache
from time import monotonic


class AuthRateLimiter:
    def __init__(self, limit: int = 20, window_seconds: int = 60, max_clients: int = 1024):
        self.limit = limit
        self.window_seconds = window_seconds
        self.max_clients = max_clients
        self._attempts: dict[str, deque[float]] = {}

    def allow(self, client: str) -> bool:
        now = monotonic()
        cutoff = now - self.window_seconds
        if client not in self._attempts and len(self._attempts) >= self.max_clients:
            for key, attempts in list(self._attempts.items()):
                if not attempts or attempts[-1] <= cutoff:
                    del self._attempts[key]
            if len(self._attempts) >= self.max_clients:
                return False
        attempts = self._attempts.setdefault(client, deque())
        while attempts and attempts[0] <= cutoff:
            attempts.popleft()
        if len(attempts) >= self.limit:
            return False
        attempts.append(now)
        return True


@lru_cache
def get_auth_limiter() -> AuthRateLimiter:
    return AuthRateLimiter()

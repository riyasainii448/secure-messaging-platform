"""Single-process, bounded realtime event delivery. Database is authoritative."""

import asyncio
from dataclasses import dataclass, field


@dataclass(eq=False)
class Connection:
    user_id: int
    queue: asyncio.Queue = field(default_factory=lambda: asyncio.Queue(maxsize=128))
    overflow: asyncio.Event = field(default_factory=asyncio.Event)


class Hub:
    def __init__(self):
        self.connections: dict[int, set[Connection]] = {}

    def add(self, connection):
        peers = self.connections.setdefault(connection.user_id, set())
        first = not peers
        peers.add(connection)
        return first

    def remove(self, connection):
        peers = self.connections.get(connection.user_id, set())
        peers.discard(connection)
        if not peers:
            self.connections.pop(connection.user_id, None)
            return True
        return False

    def publish(self, users, event):
        for user in set(users):
            for connection in tuple(self.connections.get(user, ())):
                try:
                    connection.queue.put_nowait(event)
                except asyncio.QueueFull:
                    # Do not silently lose messages: reconnect triggers history recovery.
                    connection.overflow.set()


hub = Hub()

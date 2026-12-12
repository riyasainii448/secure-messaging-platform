# Public-reference research (initial)
Documentation-level review; no source copied. Code-level verification remains incomplete.
- https://github.com/signalapp/Signal-Desktop — mature app; interaction concepts; AGPL-3.0.
- https://github.com/Sanjoy-droid/Signal-backend — Signal-inspired backend, MIT.
- https://github.com/notarious2/fastapi-chat — FastAPI, SQLAlchemy, receipts, presence, MIT.
- https://github.com/MDRyhanMunna/fastapi-websocket-chat — FastAPI, SQLite, native WS; license unverified.
- https://github.com/SaeedNix/telegram-clone — Next.js, group UI, MIT.
- https://github.com/devaaravmishra/chat-app — Next.js and frontend/backend separation, MIT.
- https://github.com/socketio/socket.io — communication library, MIT.
- https://pypi.org/project/rtcomm/ — RTComm alpha 0.0.1, MIT metadata; GitHub retrieval was unavailable.
Adopt general patterns: authenticated events, durable commit before broadcast, acknowledgements,
membership checks and reconnect recovery. No external code reuse planned.

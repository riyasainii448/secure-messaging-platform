# Technology decisions
- Next.js + TypeScript: mandated stack; App Router, interactive client components for chat.
- FastAPI over Django/Channels: built-in WebSocket endpoints and typed validation; modular monolith.
- SQLAlchemy 2 + aiosqlite + Alembic: explicit relational constraints and incremental migrations.
- SQLite: required, WAL mode, foreign key enforcement, short transactions, one writer.
- Native WebSockets over polling/Socket.IO: lightweight bidirectional events; history via REST.
- Server-managed opaque cookie sessions: revocable, store only hashes, validate origin and expiry.
- Tailwind CSS with original CSS tokens; detailed design requires the UI research phase.
- pytest and Playwright: backend integrity and isolated multi-user end-to-end journeys.
- Single backend process with durable SQLite volume; no Redis or microservices for MVP.
Batch 1B verified the resolved frontend lockfile and backend Python 3.10 dependency snapshot. ESLint 9.39.5 is pinned because ESLint 10 has incompatible peers in Next.js lint plugins. npm reports ESLint 9 deprecated; revisit when the plugins support a newer release. No global tools were upgraded.
Sources: https://fastapi.tiangolo.com/advanced/websockets/ ;
https://nextjs.org/docs/app/getting-started/server-and-client-components ;
https://www.sqlite.org/wal.html ; https://docs.sqlalchemy.org/en/20/dialects/sqlite.html .

Batch 2A security design references:
- https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html
- https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html
Opaque sessions use random 32-byte tokens, SHA-256 storage, explicit server-side expiry/revocation,
HttpOnly and SameSite cookies, Secure outside development/test, origin checks on cookie writes.
Mock OTP is a public demo mechanism; this is not production authentication. The rate limiter is
bounded and process-local; it is not a distributed abuse-control solution.

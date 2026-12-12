# High-level design
Next.js browser UI accesses FastAPI over HTTPS REST (auth, contact search, group management,
conversation/message history) and WSS (send, new messages, receipts, typing, presence).
Both transports use shared business services; SQLAlchemy persists to SQLite; an in-memory connection
manager routes events to authorized users. Single process for MVP, durable volume in deployment.
Commit message and per-recipient receipts before broadcast. Reconnect through REST reconciliation.
See diagrams/HLD.mmd.

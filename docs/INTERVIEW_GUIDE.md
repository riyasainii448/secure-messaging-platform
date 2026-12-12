# Interview walkthrough

This is an original assignment-sized modular monolith. Read the modules and use the demo, then explain the design in your own words rather than memorizing this document.

## Explain the system in 90 seconds
The Next.js TypeScript client separates workspace, thread, auth and dialogs. FastAPI exposes REST endpoints for durable operations and a cookie-authenticated WebSocket for live events. SQLAlchemy uses SQLite with WAL and foreign keys. A message and its per-recipient receipt rows commit together; live events happen only after persistence. One backend process keeps a simple in-memory connection hub; reconnect recovers pending deliveries and persistent history. The publicly shared OTP is simulated and plaintext messages are not E2EE.

## Questions to practice
- Why SQLite? Required by assignment; simple file-backed relational store with explicit constraints. WAL permits readers while writes serialize; no multi-replica assumption. What changes for higher volume? PostgreSQL and a shared event broker, not more SQLite workers.
- Why FastAPI? Typed schemas, REST routes and WebSocket support in the same process, simple async service boundary. Why Next.js? Required stack, routing and component separation; TypeScript contracts help UI/API consistency.
- How is a user authenticated? Server generates random opaque token, stores SHA-256 hash, checks expiry/revocation; cookie HttpOnly, Secure in deployment, SameSite, exact Origin on writes/socket. The fixed demo OTP is not real identity verification.
- How do duplicate sends work? `(sender_id, client_message_id)` unique constraint; same message returns original record, conflicting payload returns 409. The UI retains the same client ID on retry, not a new ID.
- What if a recipient is offline? Message and receipts persist; pending recovery pages after reconnect and history is cursor-paginated. Receipt timestamps never go backwards. Read implies delivered, not necessarily every visible pixel was viewed.
- What happens if a group admin leaves? The last admin cannot leave a non-empty group unless another member is promoted. Serialize writes before checking authority. Removed members lose access and rejoin has a new visibility boundary.
- How are typing and presence different from messages? Typing is ephemeral; connected sockets represent presence and last disconnect persists last_seen_at. Multiple devices count as one online user.
- How are reactions stored? Composite key `(message_id,user_id)` ensures one reaction per user per message. Upsert changes emoji, delete removes. Current membership and join boundary required.
- How is the list sorted/searchable? SQL summaries order by latest activity then ID; a window query selects last visible message; unread rows are recipient-owned. Search escapes wildcard input; phone exact match only.
- Why same-origin gateway? Browser cookie origin and HTTPS/WSS are simpler; API and WebSocket behind a private gateway. SQLite persists on mounted volume; bootstrap migrations and seed only empty DB.
- How did you test? pytest isolated migrated DB, ASGI HTTP and WebSocket tests, Chrome Playwright multi-user journeys, static lint/typecheck/build; deployment CI smoke planned to run a local disposable container stack.

## Honest limitations
Single process and file-backed DB; shared fixed OTP; no cryptographic exchange or E2EE; no real SMS, file uploads/calls/stories/linked devices; mobile browser layouts tested but not native apps. Theme is per browser. Presence and typing are ephemeral. Draft retry survives only while the selected thread stays open. No production-grade abuse prevention or formal accessibility audit. Describe what you would improve and why.

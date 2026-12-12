# Low-level design — implemented modules

## Frontend
- `app/login`, `app/register`, `components/auth`: validated onboarding forms, preset avatar selection, protected session resolution, error and cooldown handling.
- `conversation-workspace.tsx`: contact search, conversation summaries, unread filter, live list invalidation, group/settings dialogs, in-app notification toast and presence. Search cancels stale requests; selected membership epoch remounts message thread on rejoin.
- `message-thread.tsx`: history pagination, client-generated send ID, retry, text composer, date/sender bubbles, receipt state, reaction action and typing. Merge by message ID; keep scroll at latest only if already near bottom; read when selected document visible.
- `group-dialogs.tsx`, `settings-dialog.tsx`: native modal focus handling, picker, admin actions, confirmation, profile and local appearance.
- `lib/*-api.ts`: typed REST wrappers with credentials, cancellation, bounded timeout and no-store. `realtime.ts`: scoped WebSocket lifecycle, subscriptions, backoff and pending-message recovery. `theme.tsx`: local preference and system CSS scheme.

## Backend
- `api/deps.py`: session and trusted-origin checks. `services/auth_service.py`: normalized identity, demo OTP, token hashing and session rotation/revocation. `core/rate_limit.py`: bounded process-local auth limit. `api/auth.py`: registration/login/me/logout.
- `services/directory_service.py`: literal search, directional contacts, canonical pair key, active-member summaries with SQL history window and unread counts. `api/directory.py`: REST facade.
- `services/group_service.py`: transactional membership and admin changes; lock before authority checks; enforce 50-person ceiling and final admin. Rejoin advances history boundary. `api/groups.py`: group endpoints, realtime invalidation.
- `services/messaging_service.py`: membership, idempotent send, atomic message and recipient rows, cursor history, status and reaction aggregates. `api/messaging.py`: REST send/history.
- `services/realtime_hub.py`: per-socket bounded queue, user connections keyed by user ID; overflow reconnect. `api/realtime.py`: authenticated websocket with exact origin, session revalidation, membership recheck, frame/volume bounds, send, typing, receipt, presence and pending recovery. `services/realtime_service.py`: per-recipient monotonic acknowledgements and presence.
- `api/extras.py`: profile update, preset avatar validation, reaction upsert/delete after membership check.
- `db/session.py`, `models/entities.py`, `alembic/versions`: request-scoped async DB sessions, SQLite WAL/FK/busy timeout, eight relational tables. `scripts/bootstrap.py`: migrate then seed empty database only.

## Auth flow
Validate -> compare public mock OTP -> create/lookup user -> revoke only prior cookie session -> store hash of new random token -> commit -> HttpOnly cookie. Me and WebSocket validate unrevoked/unexpired session. Logout revokes and expires cookie. Origin validation on cookie writes; production HTTPS cookie Secure.

## Message flow
Client UUID -> authorized REST or WS send -> insert message + pending recipient rows -> commit -> response/ack and bounded fanout to eligible members. Repeated same UUID/payload resolves original message; conflicting reuse returns 409. Recipients acknowledge delivery/read; read implies delivered. Read state aggregates over original recipients. Reconnect refreshes summaries, recent history and pending deliveries; all history is accessible using cursor pagination. Typing is ephemeral and expires on client.

## Group flow
Creator becomes administrator; active roster is private to members. Admin updates lock before authority check. Final admin cannot leave non-empty group without replacement. Removed members lose REST/WS access and receive only group ID invalidation; rejoin resets role and advances joined_at beyond prior messages.

## Diagrams
See `diagrams/` for editable Mermaid HLD, ERD, components, auth, direct, group, receipts and socket lifecycle; `DIAGRAM_GUIDE.md` describes layouts and Excalidraw adaptation.

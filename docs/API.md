# API and WebSocket proposal
Authentication REST (implemented): registration/login unauthenticated, me authenticated, logout idempotent.
POST /api/auth/register, /api/auth/login, /api/auth/logout; GET /api/auth/me.

Implemented directory REST: GET /api/users/search?q=; GET/POST /api/contacts; DELETE /api/contacts/{user_id}; GET /api/conversations; POST /api/conversations/direct; GET /api/conversations/{id}.

Remaining proposed protected REST:
GET /api/messages/{id}/receipts (per-recipient detail remains optional; aggregate and mutations are implemented).
WebSocket /ws: authenticated session and exact Origin validation; event envelope type/payload.
Client: message.send, message.delivered, message.read, typing.start/stop, presence.get, ping. Reactions and profile edits use REST.
Server: connection.ready, message.ack/new, receipt.updated, typing.updated, presence.updated,
group.updated, reaction.updated, profile.updated, presence.snapshot, pong, error.
Persist before acknowledging; route only to authorized recipients.

Implemented foundation: GET /health is public and returns 200 {status: ok, database: ready, schema_revision: 0003} only when the SQLite database is readable and at the expected revision; it returns 503 for unavailable/mismatched schema. CORS uses configured exact allowed origins. Directory and conversation-summary endpoints are implemented in Batch 3A; group management is implemented in Phase 6. Durable messaging REST is implemented in Phase 4; realtime WebSocket, receipts and recovery are implemented in Phase 5.

## Authentication contracts (Batch 2A, implemented)

| Method | Endpoint | Request JSON | Success | Errors |
|---|---|---|---|---|
| POST | /api/auth/register | username and/or phone_number, display_name, otp, optional avatar_url | 201 profile + session cookie | 401 incorrect demo OTP; 409 duplicate identifier; 422 invalid input; 429 throttled |
| POST | /api/auth/login | exactly one of username/phone_number, otp | 200 profile + new session cookie | 401 invalid demo credentials; 422 invalid input; 429 throttled |
| GET | /api/auth/me | none, session cookie | 200 profile | 401 no valid session |
| POST | /api/auth/logout | none, session cookie if present | 204, clears cookie | 403 untrusted/missing Origin when cookie present |

Profile response: id, username, phone_number, display_name, avatar_url, last_seen_at, created_at.
No token or hash in JSON. Username: 3–64 ASCII alphanumeric/underscore/dot/hyphen, starts
alphanumeric, lowercased. Phone: international + followed by 8–15 digits, first digit nonzero;
spaces, parentheses and hyphens normalized. Register supports one or both identifiers. OTP exactly
six ASCII digits; configured fixed demo value. Display name 1–100 characters; one line.
Avatar null or a validated path such as /avatars/avatar-1.svg; actual presets are pending UI phase.
Unknown fields rejected. Timestamps are UTC Unix milliseconds.

Cookie smp_session is host-only, path=/, HttpOnly, SameSite=Lax; Secure outside development/test;
max_age equals session TTL. Successful register/login replaces the current cookie and revokes its
previous session; other devices' sessions stay active. Cookie-authenticated writes must send
an exact allowed Origin or the request's same origin. A CLI without a cookie can register/login
without Origin. Browser clients on the configured local frontend should use credentials: include.
Auth responses are not cached; logout is idempotent. Auth attempts are limited to 20 per minute
per client IP in the single backend process. This is demo-only and not a replacement for real
verification, distributed rate limiting or production abuse prevention.

## Contacts and conversation summaries (implemented, Batch 3A)
All routes require valid session cookies. Writes also require trusted Origin.

| Method | Endpoint | Request | Success |
|---|---|---|---|
| GET | /api/users/search | q (required), limit=20 | public user list |
| GET | /api/contacts | q optional, limit=50, offset=0 | contact list |
| POST | /api/contacts | user_id positive integer | 201 contact |
| DELETE | /api/contacts/{user_id} | none | 204 idempotent |
| GET | /api/conversations | q optional, limit=50, offset=0 | conversation summaries |
| POST | /api/conversations/direct | contact_user_id positive integer | 201 new / 200 existing summary |
| GET | /api/conversations/{id} | none | summary, active membership only |

Public user fields: id, username, display_name, avatar_url, last_seen_at (no phone).
Contact fields: user (public), created_at. Contact search by name/username or exact international
phone; user search excludes self. Duplicate add returns 409, self-target 400, missing user 404.
Contact removal is directional and does not delete conversation or history.
Direct conversation does not require pre-existing contact; sorted pair key prevents duplicates.
Summary fields: id, type, name, avatar_url, updated_at, member_count, direct_peer (public or null),
last_message (id, sender_id, body, created_at or null), unread_count. Active membership only;
preview and unread counts exclude history before current joined_at. Nonmember detail returns 404.
Sort updated_at descending then id descending. Search by group name or direct peer.

## Durable messaging (Phase 4, implemented)

- `GET /api/conversations/{id}/messages?limit=50&before_id=...`: active members only; 1-100 messages per page, ascending ID order within each page; response `{messages, next_before_id, has_more}`. Pass the cursor to load earlier history. History before the current membership join is excluded.
- `POST /api/conversations/{id}/messages`: JSON `{client_message_id, body, reply_to_id?}`. Text 1-4000 characters, not blank, no nulls; ID 8-64 ASCII letters, digits, colon, underscore, hyphen. Requires active membership and trusted Origin.
- Both endpoints expose `id, conversation_id, sender_id, sender_name, client_message_id, body, created_at` (UTC epoch milliseconds). Nonmember 404, unauthenticated 401, invalid input 422, untrusted write Origin 403.
- New send returns 201; same sender/client ID, conversation and body returns the original 200 response; conflicting reuse returns 409. Message, pending per-recipient receipt rows and conversation activity update commit atomically.
- Replies are persisted before acknowledgement. Delivery/read transitions, typing and live notification are not yet implemented.

## Realtime communication (Phase 5)

`/ws` uses the same HttpOnly session cookie and exact allowed browser Origin; missing/invalid origin or session is refused. Revalidate session on every event and at least every 5 seconds when idle. The single-process connection hub is intentionally in memory; SQLite remains authoritative for messages and receipts. Bounded connection queues close with 1013 on overflow to trigger reconnect recovery.

Events are JSON `{type,payload}`. Client: `message.send` (conversation_id, client_message_id, body), `message.delivered` / `message.read` (conversation_id, message_ids: 1-100), `typing.start` / `typing.stop` (conversation_id), `presence.get`, `ping`. Server: `connection.ready` / `presence.snapshot` (online_user_ids of co-members), `message.ack` / `message.new` (MessageView), `receipt.updated` (conversation_id, message_id, recipient_id, status, message_status, created_at), `typing.updated` (conversation_id, user_id, name, typing), `presence.updated` (user_id, online), `pong`, `error`. Unauthorized or malformed events receive a generic error. Message and typing fanout is membership-scoped; queued events recheck membership and session prior to delivery.

- REST sends use the same persist-before-broadcast service as socket sends. The existing client uses REST for a reliable idempotent acknowledgement, WebSocket for live updates.
- `POST /api/conversations/{id}/receipts`: `{message_ids:[...],status:"delivered"|"read"}`; recipient-owned receipts only, active membership and trusted Origin; returns `{updated_ids:[...]}`. Read implies delivered; repeated or downgrade requests are no-ops.
- `GET /api/messages/pending?after_id=0`: up to 100 undelivered messages for the authenticated recipient in current membership, increasing message ID; client advances cursor and acknowledges delivery in batches. On reconnect browser also refreshes conversation history and list.
- MessageView now includes aggregate `status` (`sent`, `delivered`, `read`); group status reaches delivered/read only after every original recipient reaches it.
- Online means at least one connected socket, scoped to shared conversations; last disconnect writes last_seen_at. Typing is ephemeral, sent at bounded intervals by browser, cleared on stop/disconnect and expires locally after 5.5 seconds. Read is acknowledged when an open conversation is in a visible document.
- Not a multi-instance broker or production security claim. Real E2EE and real identity verification are outside this assignment demo.

## Group management (Phase 6)

All routes require an authenticated session; mutations require trusted Origin. Group-only paths return 404 for direct chats or inactive/nonmembers. Active members can inspect the roster; only administrators can rename, add members, change roles or remove someone else. A member may leave on their own.

| Method | Endpoint | Request | Response |
| --- | --- | --- | --- |
| POST | /api/conversations/groups | name, member_ids (1-49 unique other users) | 201 conversation summary |
| PATCH | /api/conversations/{id} | name | 200 conversation summary |
| GET | /api/conversations/{id}/members | none | 200 active roster |
| POST | /api/conversations/{id}/members | user_id | 200 active roster |
| PATCH | /api/conversations/{id}/members/{user_id} | role: admin or member | 200 active roster |
| DELETE | /api/conversations/{id}/members/{user_id} | none | 204 (remove or leave) |

Group names are trimmed, one line and 1-100 characters. Creator becomes admin. Capacity 50 active members. Duplicate adds, full group, and operations that would leave a non-empty group with no administrator return 409. A final administrator must promote another member before leaving; an empty group may remain stored without active membership. Roster item: `{user: PublicUser, role, joined_at}`; summaries add `joined_at` as the current membership epoch. Removed memberships are retained as historical rows with left_at, but no longer authorize list/history/send/receipt/typing. Re-add resets role to member and advances join timestamp strictly beyond previous history. Future sends account for equal-millisecond boundaries.

`group.updated` socket event contains only `{conversation_id, active}`. Current members are notified; the removed user receives an invalidation with active=false, not group content. Reconnect revalidates selected group and its membership epoch. No migration is necessary because the existing schema supports memberships and roles.

## Profile and reactions (Phase 7)
- `PATCH /api/users/me` with `{display_name,avatar_url}` (avatar null or one of six first-party preset SVG paths). Display name trimmed, 1-100 characters, single line; unknown fields forbidden; username and phone unchanged. Returns current profile. Requires trusted Origin/session. `profile.updated` event carries `{user_id}` to active conversation peers and the owner; clients refresh public directory/profile.
- `PATCH /api/messages/{id}/reaction` with `{emoji}`: six supported choices (thumbs-up, heart, laugh, surprise, sad, thanks) or null to remove. A user has at most one reaction per message; setting the same emoji is idempotent, another replaces it, null removes. UI toggles selected emoji off. Serialized writes check current membership and message join boundary before changing data. Returns `{conversation_id,message_id,created_at,reactions:[{user_id,emoji}]}` and emits `reaction.updated` to currently eligible conversation members. Message history and pending recovery include reactions. No external media or emoji API.
- Theme preference is client-local, stored as system/light/dark, not synced with the account.

Phase 8: WebSocket accepts UTF-8 JSON text only, maximum 16,000 encoded bytes and 120 incoming events per rolling 10 seconds per connection. Binary frames close with 1003, oversize with 1009, excessive events with 1008. Offline presence carries the persisted last_seen_at timestamp.


## Quoted replies (revision 0002)
The optional positive integer `reply_to_id` may be omitted or null for a normal message. It must refer to a message in the same conversation visible to the sender's current membership. Missing, cross-conversation or pre-join targets return 404. A retry must preserve the same body, conversation and quote reference or receive 409. No client-supplied quoted text is trusted. The server derives a bounded 240-character excerpt, sender name, message ID, sender ID and created_at as `reply_to` when visible. `reply_unavailable: true` and null `reply_to` indicate a reference hidden by the recipient's membership boundary. History, pending recovery, WebSocket send/ack and live message events support this contract. A quoted excerpt cannot expose pre-join history to a new group member.


## Attachments (revision 0003)
POST /api/conversations/{id}/attachments accepts raw application/octet-stream, with X-Attachment-Metadata containing URI-encoded JSON (filename, caption, client_message_id, optional reply_to_id). Validates membership, same origin, size and approved file signatures; max 5 MiB/file and 100 MiB total. The message and blob commit atomically; retry preserves ID, body, quote and digest. History/pending/WebSocket contain metadata only. GET /api/conversations/{id}/attachments/{message_id} checks current membership and join boundary; ?inline=true previews recognized raster images only. Other formats forced to download. No malware scanner; sample data only.


## Note to Self
POST /api/conversations/self creates or returns the authenticated user's private conversation (201/200). No user ID is accepted from the client. Reserved direct_key self:<owner_id>, exactly one active member, is_self=true in summary and searchable Note to Self title. Existing history/send/attachment authorization remains membership-scoped; other users cannot discover or access this conversation. No recipient receipts for self messages. No database migration.

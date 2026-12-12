# API and WebSocket proposal
Authentication REST (implemented): registration/login unauthenticated, me authenticated, logout idempotent.
POST /api/auth/register, /api/auth/login, /api/auth/logout; GET /api/auth/me.

Implemented directory REST: GET /api/users/search?q=; GET/POST /api/contacts; DELETE /api/contacts/{user_id}; GET /api/conversations; POST /api/conversations/direct; GET /api/conversations/{id}.

Remaining proposed protected REST:
PATCH /api/users/me; POST /api/conversations/groups;
PATCH /api/conversations/{id}; GET/POST /api/conversations/{id}/members;
DELETE /api/conversations/{id}/members/{user_id}; GET /api/conversations/{id}/messages.
GET /api/messages/{id}/receipts; GET /health.
WebSocket /ws: authenticated session and exact Origin validation; event envelope type/request_id/payload.
Client: message.send, message.delivered, message.read, typing.start/stop, reaction.set/remove.
Server: connection.ready, message.ack/new, receipt.updated, typing.updated, presence.updated,
group.updated, reaction.updated, error.
Persist before acknowledging; route only to authorized recipients.

Implemented foundation: GET /health is public and returns 200 {status: ok, database: ready, schema_revision: 0001} only when the SQLite database is readable and at the expected revision; it returns 503 for unavailable/mismatched schema. CORS uses configured exact allowed origins. Directory and conversation-summary endpoints are implemented in Batch 3A; message, group management and WebSocket events remain proposed.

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

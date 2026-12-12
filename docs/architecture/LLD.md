# Low-level design
Proposed services: auth, user, contacts, conversations, groups, messages, receipts, reactions,
presence and connection manager. Each uses a scoped transaction; verify membership and role on
every operation. Server derives sender identity from authenticated session.
Frontend modules include AppShell, ConversationList, ChatHeader, MessageList, MessageBubble,
MessageComposer, GroupMembers, SettingsPanel and WebSocketProvider.
Sending: client UUID -> validate -> insert message and receipts -> commit -> acknowledge -> broadcast.
Recipient delivery and read acknowledgements are monotonic and idempotent. Typing is transient with
expiry. Reconnect uses bounded retry and history reconciliation with message-ID deduplication.
No implementation beyond scaffold yet.

## Authentication implementation
app/schemas/auth.py: validates and normalizes identifiers, OTP, display name and first-party avatar path.
app/services/auth_service.py: compares configured demo OTP; finds users; creates accounts and sessions
atomically; SHA-256 hashes random opaque tokens; validates expiry/revocation and revokes current session.
app/api/deps.py: reusable cookie authentication and trusted-Origin guard.
app/api/auth.py: four routes, cookie settings and rate-limit integration.
app/core/rate_limit.py: capped in-memory per-IP sliding-window throttling.

Registration: validate -> compare demo OTP -> flush new user -> revoke only prior browser session
(if any) -> insert hashed session -> commit -> respond 201 and Set-Cookie. On unique collision,
rollback; return 409 without replacing existing cookie. Login: verify OTP -> find user ->
rotate current session -> commit -> 200 profile + new cookie. Me: hash well-formed cookie and
lookup unrevoked, unexpired row joined to user. Logout: validate Origin -> revoke hash -> commit
-> 204 and expire cookie. Independent sessions remain valid.

# Database design — implemented (revision 0003)

## Engine and migrations
SQLite via SQLAlchemy 2.0 asynchronous ORM and aiosqlite. Alembic revision 0001 creates all
eight initial business tables. Revision 0002 adds a nullable self-referencing message quote column without rebuilding existing rows. Revision 0003 adds a separate bounded attachment BLOB table. Each SQLAlchemy connection sets foreign_keys=ON, a 5000 ms busy timeout,
and WAL mode for file databases. Relative database paths resolve from the backend directory.
Services own commit/rollback; request-scoped sessions close automatically. Importing modules
does not create the database. UTC timestamps are integer Unix epoch milliseconds.

## Column and constraint register

| Table | Columns (SQLite types; ? = nullable) | Primary/unique keys |
|---|---|---|
| users | id INTEGER; username TEXT?; phone_number TEXT?; display_name TEXT; avatar_url TEXT?; last_seen_at INTEGER?; created_at INTEGER | PK id; unique username (ASCII case-insensitive), unique phone_number |
| sessions | id INTEGER; token_hash TEXT; user_id INTEGER; created_at INTEGER; expires_at INTEGER; revoked_at INTEGER? | PK id; unique token_hash |
| contacts | owner_id INTEGER; contact_user_id INTEGER; created_at INTEGER | composite PK owner_id, contact_user_id |
| conversations | id INTEGER; type TEXT; name TEXT?; avatar_url TEXT?; direct_key TEXT?; created_by INTEGER; created_at INTEGER; updated_at INTEGER | PK id; unique direct_key (NULL for groups) |
| conversation_members | conversation_id INTEGER; user_id INTEGER; role TEXT; joined_at INTEGER; left_at INTEGER? | composite PK conversation_id, user_id |
| messages | id INTEGER; conversation_id INTEGER; sender_id INTEGER; client_message_id TEXT; body TEXT; reply_to_id INTEGER?; created_at INTEGER | PK id (AUTOINCREMENT); unique sender_id, client_message_id |
| message_receipts | message_id INTEGER; recipient_id INTEGER; delivered_at INTEGER?; read_at INTEGER? | composite PK message_id, recipient_id |
| message_reactions | message_id INTEGER; user_id INTEGER; emoji TEXT; created_at INTEGER | composite PK message_id, user_id |
| message_attachments | message_id INTEGER; filename TEXT; content_type TEXT; size INTEGER; digest TEXT; content BLOB | PK message_id |

The migration declares VARCHAR lengths for readability; SQLite does not enforce those lengths.
Service validation will enforce input limits and normalize identifiers.

## Foreign keys and delete behavior
- sessions.user_id -> users.id: CASCADE
- contacts.owner_id/contact_user_id -> users.id: CASCADE
- conversations.created_by -> users.id: RESTRICT
- conversation_members.conversation_id -> conversations.id: CASCADE
- conversation_members.user_id -> users.id: RESTRICT
- messages.conversation_id -> conversations.id: CASCADE
- messages.sender_id -> users.id: RESTRICT
- messages.reply_to_id -> messages.id: NO ACTION (nullable; preserve referenced history)
- message_receipts.message_id -> messages.id: CASCADE
- message_receipts.recipient_id -> users.id: RESTRICT
- message_reactions.message_id -> messages.id: CASCADE
- message_reactions.user_id -> users.id: RESTRICT
- message_attachments.message_id -> messages.id: CASCADE

No user deletion or conversation deletion API is planned for the mandatory MVP. These constraints
make explicit future deletion operations safe and avoid silently losing historical data.

## Integrity checks
- Users must have one nonempty identifier and nonempty display name.
- Session hash length is 64; expiry after creation, revocation not before creation.
- Self-contact forbidden; contacts directional.
- Conversation type direct/group; direct requires a unique nonempty key; groups require name
  and null direct key. Updated time cannot precede creation.
- Membership role admin/member; left_at cannot precede joined_at.
- Nonempty client message ID and body; duplicate retries rejected for same sender/client ID.
- Read timestamp requires delivery and cannot precede it.
- One nonempty reaction per user/message.
- Message IDs never reused after explicit deletion.

## Indexes
Nine explicitly declared secondary indexes plus PK/unique indexes:
- sessions(expires_at), sessions(user_id)
- contacts(contact_user_id)
- conversations(updated_at), conversations(created_by)
- conversation_members(user_id, left_at)
- messages(conversation_id, id)
- message_receipts(recipient_id, read_at)
- message_reactions(user_id)

Nine secondary indexes are listed above; unique indexes already cover token_hash, username,
phone_number, direct_key and the sender/client ID pair.

## Service-level responsibilities (pending)
- Implemented in Batch 2A: normalize username/phone, hash session tokens, verify server-side session expiry/revocation.
- Construct canonical sorted direct pair, require exactly two direct participants.
- Enforce current membership, group administrator authority and final-admin protection.
- Preserve historical membership/receipts, restrict history to current join boundary.
- Validate per-recipient authorization and monotonic timestamp updates, never mark server send as delivery.
- Validate whitespace, length, supported emoji and privacy choices.
- Persist message + receipt rows atomically before acknowledgement; manage group aggregate status.

## Verification (Batch 1C)
42 database tests passed. Migration upgrade, downgrade/re-upgrade, model drift, constraints,
ORM relationships, per-recipient receipts, rollback, cascades, ID monotonicity, WAL, and persistence
after reopening were tested against temporary SQLite files. Local backend/data/app.sqlite3 was
initialized at revision 0001: integrity_check=ok, foreign_key_check empty, zero business rows.
The generated database and virtual environment are ignored by Git. Batch 2B seeded the local database after this initial empty-schema verification. See below.

## Fictional seed data (Batch 2B)
The local database contains versioned fictional fixtures: 4 demo usernames, 10 contact relationships,
3 direct conversations, 1 group, 10 active memberships, 15 messages, 25 receipts (2 pending, 2 delivered
unread, 21 read). No session secrets or actual phone numbers are seeded. Timestamps are relative to
initial creation; reruns do not update timestamps or overwrite user edits.
Seed uses one transaction and reserved demo usernames plus stable seed:v1 message identifiers.
If reserved usernames exist without all expected message markers, it refuses to proceed; a successful
rerun inserts zero rows. The migration and seed command reproduce the dataset from a fresh database.

## Phase 6 membership lifecycle
Group writes serialize via the SQLite conversation-row update before checking live authority. The final admin cannot demote or leave a non-empty group without another active admin. Rejoining reuses the membership primary key, resets role and advances joined_at beyond existing messages; send timestamps respect active membership joins even within the same millisecond. Historical receipts remain attached to the original recipients. No schema change was required.

Note to Self uses a reserved direct_key self:<owner_id> with one active member, distinct from normal canonical two-user direct keys. No new schema or migration; the service enforces the one-member invariant and all existing membership-scoped APIs apply.

"""Versioned, transaction-safe fictional sample data for the demo."""

from dataclasses import dataclass

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.base import utc_now_ms
from app.models import Contact, Conversation, ConversationMember, Message, MessageReceipt, User

MINUTE = 60_000
USERS = {
    "alice": "Alice Example",
    "bob": "Bob Example",
    "charlie": "Charlie Example",
    "dana": "Dana Example",
}
CONTACTS = {
    "alice": ("bob", "charlie", "dana"),
    "bob": ("alice", "charlie"),
    "charlie": ("alice", "bob", "dana"),
    "dana": ("alice", "charlie"),
}
CONVERSATIONS = {
    "ab": ("alice", "bob"),
    "ac": ("alice", "charlie"),
    "ad": ("alice", "dana"),
    "group": ("alice", "bob", "charlie", "dana"),
}


@dataclass(frozen=True)
class SampleMessage:
    conversation: str
    key: str
    sender: str
    age_minutes: int
    body: str
    # One status per recipient. Omitted recipients get a read receipt.
    states: tuple[tuple[str, str], ...] = ()


MESSAGES = (
    SampleMessage("ab", "ab-01", "alice", 180, "Hey Bob! Are you free for a quick chat?"),
    SampleMessage("ab", "ab-02", "bob", 175, "Yes, just finished reviewing the project."),
    SampleMessage(
        "ab", "ab-03", "alice", 170, "Great! Let's look at the message workflow tomorrow."
    ),
    SampleMessage("ab", "ab-04", "bob", 165, "Sounds good. I'll bring my notes."),
    SampleMessage(
        "ab", "ab-05", "bob", 7, "Also, the demo accounts are ready.", (("alice", "delivered"),)
    ),
    SampleMessage("ac", "ac-01", "charlie", 240, "Did you try the new conversation search?"),
    SampleMessage("ac", "ac-02", "alice", 230, "Not yet. I'll test it after lunch."),
    SampleMessage("ac", "ac-03", "charlie", 95, "No rush, let me know how it goes."),
    SampleMessage("ad", "ad-01", "alice", 360, "Hi Dana, welcome to the demo!"),
    SampleMessage(
        "ad", "ad-02", "dana", 45, "Thanks! Excited to try the group chat.", (("alice", "sent"),)
    ),
    SampleMessage("group", "g-01", "alice", 120, "Welcome everyone to the Demo Study Group."),
    SampleMessage("group", "g-02", "bob", 115, "Hello! I'll share the testing checklist here."),
    SampleMessage("group", "g-03", "charlie", 110, "Perfect. I'll review the database design."),
    SampleMessage("group", "g-04", "dana", 105, "I'll try the mobile view once it's ready."),
    SampleMessage(
        "group",
        "g-05",
        "alice",
        5,
        "Thanks team! Let's keep the demo data fictional.",
        (("bob", "read"), ("charlie", "delivered"), ("dana", "sent")),
    ),
)


class SeedConflict(RuntimeError):
    """Existing reserved identifiers are not a complete recognizable sample dataset."""


@dataclass(frozen=True)
class SeedResult:
    created: bool
    users: int
    contacts: int
    conversations: int
    members: int
    messages: int
    receipts: int


def sample_id(message: SampleMessage) -> str:
    return f"seed:v1:{message.key}"


def expected_result(created: bool) -> SeedResult:
    # Metrics count inserted rows, not the current size of an edited demo.
    if not created:
        return SeedResult(False, 0, 0, 0, 0, 0, 0)
    return SeedResult(
        created=created,
        users=len(USERS),
        contacts=sum(map(len, CONTACTS.values())),
        conversations=len(CONVERSATIONS),
        members=sum(map(len, CONVERSATIONS.values())),
        messages=len(MESSAGES),
        receipts=sum(len(CONVERSATIONS[m.conversation]) - 1 for m in MESSAGES),
    )


async def already_seeded(db: AsyncSession, users: dict[str, User]) -> bool:
    reserved = {f"demo_{key}" for key in USERS}
    if set(users) != reserved:
        return False
    expected = {(users[f"demo_{m.sender}"].id, sample_id(m)) for m in MESSAGES}
    rows = await db.execute(
        select(Message.sender_id, Message.client_message_id).where(
            Message.sender_id.in_([user.id for user in users.values()]),
            Message.client_message_id.in_([sample_id(m) for m in MESSAGES]),
        )
    )
    return set(rows.all()) == expected


async def seed_demo(db: AsyncSession) -> SeedResult:
    """Add the complete dataset once. Never update or reset existing records."""
    async with db.begin():
        usernames = [f"demo_{key}" for key in USERS]
        existing = {
            user.username: user
            for user in (await db.scalars(select(User).where(User.username.in_(usernames)))).all()
        }
        if existing:
            if await already_seeded(db, existing):
                return expected_result(False)
            raise SeedConflict(
                "Reserved demo usernames already exist without the complete seed markers. "
                "No records were changed; use a fresh demo database or review the conflict manually."
            )

        now = utc_now_ms()
        created = now - 2 * 24 * 60 * MINUTE
        users = {
            key: User(
                username=f"demo_{key}",
                display_name=display_name,
                created_at=created,
                last_seen_at=now - (index + 1) * 20 * MINUTE,
            )
            for index, (key, display_name) in enumerate(USERS.items())
        }
        db.add_all(users.values())
        await db.flush()
        db.add_all(
            Contact(
                owner_id=users[owner].id,
                contact_user_id=users[contact].id,
                created_at=created + MINUTE,
            )
            for owner, contacts in CONTACTS.items()
            for contact in contacts
        )

        for key, member_keys in CONVERSATIONS.items():
            group = key == "group"
            times = [
                now - item.age_minutes * MINUTE for item in MESSAGES if item.conversation == key
            ]
            direct_key = (
                None
                if group
                else ":".join(
                    str(user_id) for user_id in sorted(users[member].id for member in member_keys)
                )
            )
            conversation = Conversation(
                type="group" if group else "direct",
                name="Demo Study Group" if group else None,
                direct_key=direct_key,
                created_by=users[member_keys[0]].id,
                created_at=min(times) - MINUTE,
                updated_at=max(times),
            )
            db.add(conversation)
            await db.flush()
            db.add_all(
                ConversationMember(
                    conversation_id=conversation.id,
                    user_id=users[member].id,
                    role="admin" if group and member == member_keys[0] else "member",
                    joined_at=conversation.created_at,
                )
                for member in member_keys
            )
            for item in sorted(
                (m for m in MESSAGES if m.conversation == key), key=lambda m: -m.age_minutes
            ):
                sent_at = now - item.age_minutes * MINUTE
                message = Message(
                    conversation_id=conversation.id,
                    sender_id=users[item.sender].id,
                    client_message_id=sample_id(item),
                    body=item.body,
                    created_at=sent_at,
                )
                db.add(message)
                await db.flush()
                statuses = dict(item.states)
                for recipient in member_keys:
                    if recipient == item.sender:
                        continue
                    state = statuses.get(recipient, "read")
                    db.add(
                        MessageReceipt(
                            message_id=message.id,
                            recipient_id=users[recipient].id,
                            delivered_at=sent_at + 1000 if state in {"delivered", "read"} else None,
                            read_at=sent_at + 2000 if state == "read" else None,
                        )
                    )
    return expected_result(True)

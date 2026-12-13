"""Contact discovery and authorized conversation summaries."""

import re

from sqlalchemy import and_, delete, exists, func, or_, select
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import aliased

from app.db.base import utc_now_ms
from app.models import Contact, Conversation, ConversationMember, Message, MessageReceipt, User
from app.schemas.directory import ContactView, ConversationSummary, MessagePreview, PublicUser


class DirectoryError(Exception):
    def __init__(self, status: int, detail: str):
        self.status = status
        self.detail = detail
        super().__init__(detail)


def user_matches(q: str):
    if q.startswith("+"):
        phone = re.sub(r"[ ()-]", "", q)
        if not re.fullmatch(r"\+[1-9][0-9]{7,14}", phone):
            raise DirectoryError(422, "Use a complete international phone number")
        return User.phone_number == phone
    # Escape user-supplied SQL LIKE wildcards. Phone numbers are exact-match only.
    return or_(
        User.username.icontains(q, autoescape=True), User.display_name.icontains(q, autoescape=True)
    )


async def search_users(db: AsyncSession, owner_id: int, q: str, limit: int) -> list[PublicUser]:
    q = q.strip()
    if not q:
        raise DirectoryError(422, "Search cannot be blank")
    rows = (
        await db.scalars(
            select(User)
            .where(User.id != owner_id, user_matches(q))
            .order_by(User.display_name, User.id)
            .limit(limit)
        )
    ).all()
    return [PublicUser.model_validate(row) for row in rows]


async def list_contacts(db: AsyncSession, owner_id: int, q: str | None, limit: int, offset: int):
    stmt = (
        select(Contact, User)
        .join(User, Contact.contact_user_id == User.id)
        .where(Contact.owner_id == owner_id)
    )
    if q and q.strip():
        stmt = stmt.where(user_matches(q.strip()))
    rows = (
        await db.execute(stmt.order_by(User.display_name, User.id).limit(limit).offset(offset))
    ).all()
    return [
        ContactView(user=PublicUser.model_validate(user), created_at=contact.created_at)
        for contact, user in rows
    ]


async def target_user(db: AsyncSession, owner_id: int, target_id: int) -> User:
    if owner_id == target_id:
        raise DirectoryError(400, "Cannot select yourself")
    user = await db.get(User, target_id)
    if user is None:
        raise DirectoryError(404, "User not found")
    return user


async def add_contact(db: AsyncSession, owner_id: int, target_id: int) -> ContactView:
    user = await target_user(db, owner_id, target_id)
    user_view = PublicUser.model_validate(user)
    now = utc_now_ms()
    result = await db.execute(
        insert(Contact)
        .values(owner_id=owner_id, contact_user_id=target_id, created_at=now)
        .on_conflict_do_nothing(index_elements=["owner_id", "contact_user_id"])
    )
    if result.rowcount == 0:
        await db.rollback()
        raise DirectoryError(409, "Contact already exists")
    await db.commit()
    return ContactView(user=user_view, created_at=now)


async def remove_contact(db: AsyncSession, owner_id: int, target_id: int) -> None:
    await db.execute(
        delete(Contact).where(Contact.owner_id == owner_id, Contact.contact_user_id == target_id)
    )
    await db.commit()


async def conversation_summaries(
    db: AsyncSession,
    owner_id: int,
    q: str | None = None,
    limit: int = 50,
    offset: int = 0,
    conversation_id: int | None = None,
):
    own = aliased(ConversationMember)
    stmt = select(Conversation, own.joined_at).join(
        own,
        and_(
            own.conversation_id == Conversation.id, own.user_id == owner_id, own.left_at.is_(None)
        ),
    )
    if conversation_id is not None:
        stmt = stmt.where(Conversation.id == conversation_id)
    if q and q.strip():
        q = q.strip()
        peer = aliased(ConversationMember)
        peer_match = exists(
            select(1)
            .select_from(peer)
            .join(User, peer.user_id == User.id)
            .where(
                peer.conversation_id == Conversation.id,
                peer.user_id != owner_id,
                peer.left_at.is_(None),
                user_matches(q),
            )
        )
        # Group names are searchable; direct chats search the other participant.
        stmt = stmt.where(
            or_(
                and_(Conversation.type == "group", Conversation.name.icontains(q, autoescape=True)),
                and_(Conversation.type == "direct", peer_match),
                and_(
                    Conversation.direct_key == f"self:{owner_id}",
                    Conversation.name.icontains(q, autoescape=True),
                ),
            )
        )
    items = (
        await db.execute(
            stmt.order_by(Conversation.updated_at.desc(), Conversation.id.desc())
            .limit(limit)
            .offset(offset)
        )
    ).all()
    if not items:
        return []
    ids = [c.id for c, _ in items]
    member_rows = (
        await db.execute(
            select(ConversationMember.conversation_id, User)
            .join(User, ConversationMember.user_id == User.id)
            .where(
                ConversationMember.conversation_id.in_(ids), ConversationMember.left_at.is_(None)
            )
        )
    ).all()
    members = {cid: [] for cid in ids}
    for cid, user in member_rows:
        members[cid].append(user)
    # One history preview per conversation, filtered by the member's current join boundary.
    visible = aliased(ConversationMember)
    ranked = (
        select(
            Message.id.label("id"),
            Message.conversation_id.label("cid"),
            func.row_number()
            .over(partition_by=Message.conversation_id, order_by=Message.id.desc())
            .label("rank"),
        )
        .join(
            visible,
            and_(
                visible.conversation_id == Message.conversation_id,
                visible.user_id == owner_id,
                visible.left_at.is_(None),
                Message.created_at >= visible.joined_at,
            ),
        )
        .where(Message.conversation_id.in_(ids))
        .subquery()
    )
    previews = {
        cid: msg
        for cid, msg in (
            await db.execute(
                select(ranked.c.cid, Message)
                .join(Message, Message.id == ranked.c.id)
                .where(ranked.c.rank == 1)
            )
        ).all()
    }
    unread = dict(
        (
            await db.execute(
                select(Message.conversation_id, func.count())
                .join(MessageReceipt, MessageReceipt.message_id == Message.id)
                .join(
                    visible,
                    and_(
                        visible.conversation_id == Message.conversation_id,
                        visible.user_id == owner_id,
                        visible.left_at.is_(None),
                        Message.created_at >= visible.joined_at,
                    ),
                )
                .where(
                    Message.conversation_id.in_(ids),
                    MessageReceipt.recipient_id == owner_id,
                    MessageReceipt.read_at.is_(None),
                    Message.sender_id != owner_id,
                )
                .group_by(Message.conversation_id)
            )
        ).all()
    )
    results = []
    for conv, joined_at in items:
        peers = [member for member in members[conv.id] if member.id != owner_id]
        peer = peers[0] if conv.type == "direct" and len(peers) == 1 else None
        preview = previews.get(conv.id)
        results.append(
            ConversationSummary(
                id=conv.id,
                type=conv.type,
                name=conv.name,
                avatar_url=conv.avatar_url,
                updated_at=conv.updated_at,
                member_count=len(members[conv.id]),
                joined_at=joined_at,
                direct_peer=PublicUser.model_validate(peer) if peer else None,
                last_message=MessagePreview.model_validate(preview) if preview else None,
                unread_count=unread.get(conv.id, 0),
                is_self=conv.direct_key == f"self:{owner_id}" and len(members[conv.id]) == 1,
            )
        )
    return results


async def get_conversation(db: AsyncSession, owner_id: int, conversation_id: int):
    rows = await conversation_summaries(db, owner_id, conversation_id=conversation_id)
    if not rows:
        raise DirectoryError(404, "Conversation not found")
    return rows[0]


async def get_or_create_direct(db: AsyncSession, owner_id: int, target_id: int):
    await target_user(db, owner_id, target_id)
    key = ":".join(map(str, sorted((owner_id, target_id))))
    now = utc_now_ms()
    result = await db.execute(
        insert(Conversation)
        .values(type="direct", direct_key=key, created_by=owner_id, created_at=now, updated_at=now)
        .on_conflict_do_nothing(index_elements=["direct_key"])
    )
    created = result.rowcount == 1
    conversation = await db.scalar(select(Conversation).where(Conversation.direct_key == key))
    if conversation is None:
        raise RuntimeError("Direct conversation insert did not resolve")
    cid = conversation.id
    if created:
        db.add_all(
            ConversationMember(conversation_id=cid, user_id=uid, role="member", joined_at=now)
            for uid in (owner_id, target_id)
        )
    else:
        active = (
            await db.scalars(
                select(ConversationMember.user_id).where(
                    ConversationMember.conversation_id == cid, ConversationMember.left_at.is_(None)
                )
            )
        ).all()
        if set(active) != {owner_id, target_id}:
            await db.rollback()
            raise DirectoryError(409, "Direct conversation membership is inconsistent")
    await db.commit()
    return await get_conversation(db, owner_id, cid), created


async def get_or_create_self(db: AsyncSession, owner_id: int):
    # Reserved key namespace avoids collisions with ordinary two-user direct conversations.
    key = f"self:{owner_id}"
    now = utc_now_ms()
    result = await db.execute(
        insert(Conversation)
        .values(
            type="direct",
            name="Note to Self",
            direct_key=key,
            created_by=owner_id,
            created_at=now,
            updated_at=now,
        )
        .on_conflict_do_nothing(index_elements=["direct_key"])
    )
    created = result.rowcount == 1
    conversation = await db.scalar(select(Conversation).where(Conversation.direct_key == key))
    cid = conversation.id
    if created:
        db.add(
            ConversationMember(conversation_id=cid, user_id=owner_id, role="member", joined_at=now)
        )
    else:
        active = (
            await db.scalars(
                select(ConversationMember.user_id).where(
                    ConversationMember.conversation_id == cid, ConversationMember.left_at.is_(None)
                )
            )
        ).all()
        if active != [owner_id]:
            await db.rollback()
            raise DirectoryError(409, "Note to Self membership is inconsistent")
    await db.commit()
    return await get_conversation(db, owner_id, cid), created

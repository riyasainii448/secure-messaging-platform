"""Group lifecycle, serialized membership writes and administrator invariants."""

from sqlalchemy import func, select, update

from app.db.base import utc_now_ms
from app.models import Conversation, ConversationMember, Message, User
from app.schemas.directory import PublicUser
from app.schemas.groups import GroupMember
from app.services.directory_service import DirectoryError, get_conversation
from app.services.messaging_service import require_member
from app.services.realtime_hub import hub
from app.services.realtime_service import members

MAX_MEMBERS = 50


async def group(db, uid, cid, *, write=False, admin=False):
    if write:
        # SQLite serializes writers. Take the write lock before checking roles/membership.
        await db.execute(
            update(Conversation)
            .where(Conversation.id == cid, Conversation.type == "group")
            .values(updated_at=Conversation.updated_at)
        )
    conversation = await db.get(Conversation, cid)
    if conversation is None or conversation.type != "group":
        raise DirectoryError(404, "Group not found")
    member = await require_member(db, uid, cid)
    if admin and member.role != "admin":
        raise DirectoryError(403, "Group administrator required")
    return conversation, member


async def notify(db, cid, extra=()):
    # Only a conversation-ID invalidation goes to removed users. No content or roster.
    hub.publish(
        set(await members(db, cid)) | set(extra),
        {"type": "group.updated", "payload": {"conversation_id": cid}},
    )


async def create(db, uid, data):
    if uid in data.member_ids:
        raise DirectoryError(400, "You are already included as creator")
    found = set((await db.scalars(select(User.id).where(User.id.in_(data.member_ids)))).all())
    if found != set(data.member_ids):
        raise DirectoryError(404, "One or more users not found")
    now = utc_now_ms()
    conversation = Conversation(
        type="group", name=data.name, created_by=uid, created_at=now, updated_at=now
    )
    db.add(conversation)
    await db.flush()
    cid = conversation.id
    db.add_all(
        ConversationMember(
            conversation_id=cid,
            user_id=user_id,
            role="admin" if user_id == uid else "member",
            joined_at=now,
        )
        for user_id in [uid, *data.member_ids]
    )
    await db.commit()
    await notify(db, cid)
    return await get_conversation(db, uid, cid)


async def roster(db, uid, cid):
    await group(db, uid, cid)
    rows = (
        await db.execute(
            select(ConversationMember, User)
            .join(User, User.id == ConversationMember.user_id)
            .where(ConversationMember.conversation_id == cid, ConversationMember.left_at.is_(None))
            .order_by(ConversationMember.role, User.display_name, User.id)
        )
    ).all()
    return [
        GroupMember(
            user=PublicUser.model_validate(user), role=member.role, joined_at=member.joined_at
        )
        for member, user in rows
    ]


async def rename(db, uid, cid, name):
    conversation, _ = await group(db, uid, cid, write=True, admin=True)
    conversation.name = name
    await db.commit()
    await notify(db, cid)
    return await get_conversation(db, uid, cid)


async def add(db, uid, cid, target):
    await group(db, uid, cid, write=True, admin=True)
    if await db.get(User, target) is None:
        raise DirectoryError(404, "User not found")
    member = await db.get(ConversationMember, (cid, target))
    if member is not None and member.left_at is None:
        raise DirectoryError(409, "User is already a group member")
    if len(await members(db, cid)) >= MAX_MEMBERS:
        raise DirectoryError(409, "Group is full")
    latest = await db.scalar(
        select(func.max(Message.created_at)).where(Message.conversation_id == cid)
    )
    # Strictly after existing history even if two writes share a millisecond.
    now = max(utc_now_ms(), (latest or 0) + 1, (member.left_at or 0) + 1 if member else 0)
    if member is None:
        db.add(
            ConversationMember(conversation_id=cid, user_id=target, joined_at=now, role="member")
        )
    else:
        member.joined_at = now
        member.left_at = None
        member.role = "member"
    await db.commit()
    await notify(db, cid)
    return await roster(db, uid, cid)


async def role(db, uid, cid, target, new_role):
    await group(db, uid, cid, write=True, admin=True)
    member = await require_member(db, target, cid)
    if member.role == "admin" and new_role == "member":
        admins = await db.scalar(
            select(func.count())
            .select_from(ConversationMember)
            .where(
                ConversationMember.conversation_id == cid,
                ConversationMember.left_at.is_(None),
                ConversationMember.role == "admin",
            )
        )
        if admins <= 1:
            raise DirectoryError(409, "Promote another administrator first")
    member.role = new_role
    await db.commit()
    await notify(db, cid)
    return await roster(db, uid, cid)


async def remove(db, uid, cid, target):
    _, actor = await group(db, uid, cid, write=True, admin=uid != target)
    member = actor if uid == target else await require_member(db, target, cid)
    if member.role == "admin":
        remaining = (
            await db.scalars(
                select(ConversationMember)
                .where(
                    ConversationMember.conversation_id == cid,
                    ConversationMember.left_at.is_(None),
                    ConversationMember.user_id != target,
                )
                .order_by(ConversationMember.joined_at, ConversationMember.user_id)
            )
        ).all()
        if remaining and not any(m.role == "admin" for m in remaining):
            # Explicitly protect the final admin; a leaving final admin must hand over first.
            raise DirectoryError(
                409,
                "Promote another administrator before leaving or removing the final administrator",
            )
    member.left_at = max(utc_now_ms(), member.joined_at)
    await db.commit()
    await notify(db, cid, [target])

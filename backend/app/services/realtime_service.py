"""Membership-scoped realtime events and durable monotonic receipts."""

from sqlalchemy import func, select, update
from sqlalchemy.orm import aliased

from app.db.base import utc_now_ms
from app.models import ConversationMember, Message, MessageReceipt, User
from app.services.messaging_service import message_statuses, require_member
from app.services.realtime_hub import hub


async def members(db, cid, created_at=None):
    query = select(ConversationMember.user_id).where(
        ConversationMember.conversation_id == cid, ConversationMember.left_at.is_(None)
    )
    if created_at is not None:
        query = query.where(ConversationMember.joined_at <= created_at)
    return (await db.scalars(query)).all()


async def peers(db, uid):
    other = aliased(ConversationMember)
    return set(
        (
            await db.scalars(
                select(other.user_id)
                .join(
                    ConversationMember, ConversationMember.conversation_id == other.conversation_id
                )
                .where(
                    ConversationMember.user_id == uid,
                    ConversationMember.left_at.is_(None),
                    other.left_at.is_(None),
                    other.user_id != uid,
                )
            )
        ).all()
    )


async def publish_message(db, message):
    hub.publish(
        await members(db, message.conversation_id, message.created_at),
        {"type": "message.new", "payload": message.model_dump()},
    )


async def mark_receipts(db, uid, cid, ids, status):
    member = await require_member(db, uid, cid)
    eligible = select(Message.id).where(
        Message.id.in_(ids),
        Message.conversation_id == cid,
        Message.created_at >= member.joined_at,
        Message.sender_id != uid,
    )
    now = utc_now_ms()
    condition = (
        MessageReceipt.read_at.is_(None)
        if status == "read"
        else MessageReceipt.delivered_at.is_(None)
    )
    values = {"delivered_at": func.coalesce(MessageReceipt.delivered_at, now)}
    if status == "read":
        values["read_at"] = func.max(func.coalesce(MessageReceipt.delivered_at, now), now)
    changed = (
        await db.scalars(
            update(MessageReceipt)
            .where(
                MessageReceipt.recipient_id == uid,
                MessageReceipt.message_id.in_(eligible),
                condition,
            )
            .values(**values)
            .returning(MessageReceipt.message_id)
        )
    ).all()
    # Membership may have changed while acquiring the SQLite write lock.
    original_joined_at = member.joined_at
    await db.refresh(member)
    if member.left_at is not None or member.joined_at != original_joined_at:
        await db.rollback()
        return []
    if changed:
        changed = (
            await db.scalars(
                select(Message.id).where(
                    Message.id.in_(changed), Message.created_at >= member.joined_at
                )
            )
        ).all()
    await db.commit()
    if changed:
        rows = (
            await db.execute(
                select(Message.id, Message.sender_id, Message.created_at).where(
                    Message.id.in_(changed)
                )
            )
        ).all()
        statuses = await message_statuses(db, changed)
        for mid, sender_id, created_at in rows:
            hub.publish(
                [sender_id, uid],
                {
                    "type": "receipt.updated",
                    "payload": {
                        "conversation_id": cid,
                        "message_id": mid,
                        "created_at": created_at,
                        "recipient_id": uid,
                        "status": status,
                        "message_status": statuses.get(mid, "sent"),
                    },
                },
            )
    return changed


async def announce_presence(db, uid, online):
    last_seen_at = None
    if not online:
        last_seen_at = utc_now_ms()
        await db.execute(update(User).where(User.id == uid).values(last_seen_at=last_seen_at))
        await db.commit()
    hub.publish(
        await peers(db, uid),
        {
            "type": "presence.updated",
            "payload": {"user_id": uid, "online": online, "last_seen_at": last_seen_at},
        },
    )

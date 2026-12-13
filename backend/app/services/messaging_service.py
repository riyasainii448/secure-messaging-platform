"""Durable, authorized message history and idempotent sends."""

from sqlalchemy import func, select, update
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.base import utc_now_ms
from app.models import (
    Conversation,
    ConversationMember,
    Message,
    MessageAttachment,
    MessageReaction,
    MessageReceipt,
    User,
)
from app.schemas.messaging import (
    AttachmentView,
    MessageCreate,
    MessagePage,
    MessageView,
    ReactionView,
    ReplyView,
)
from app.services.directory_service import DirectoryError


async def require_member(db: AsyncSession, owner_id: int, conversation_id: int):
    member = await db.scalar(
        select(ConversationMember).where(
            ConversationMember.conversation_id == conversation_id,
            ConversationMember.user_id == owner_id,
            ConversationMember.left_at.is_(None),
        )
    )
    if member is None:
        raise DirectoryError(404, "Conversation not found")
    return member


async def message_statuses(db, ids):
    rows = (
        await db.execute(
            select(
                MessageReceipt.message_id,
                func.count(),
                func.count(MessageReceipt.delivered_at),
                func.count(MessageReceipt.read_at),
            )
            .where(MessageReceipt.message_id.in_(ids))
            .group_by(MessageReceipt.message_id)
        )
    ).all()
    return {
        mid: "read" if total == read else "delivered" if total == delivered else "sent"
        for mid, total, delivered, read in rows
    }


async def reaction_lists(db, ids):
    rows = (
        await db.execute(
            select(MessageReaction.message_id, MessageReaction.user_id, MessageReaction.emoji)
            .where(MessageReaction.message_id.in_(ids))
            .order_by(MessageReaction.user_id)
        )
    ).all()
    result = {}
    for mid, uid, emoji in rows:
        result.setdefault(mid, []).append(ReactionView(user_id=uid, emoji=emoji))
    return result


async def quoted_messages(db, messages):
    ids = {message.reply_to_id for message in messages if message.reply_to_id is not None}
    if not ids:
        return {}
    rows = (
        await db.execute(
            select(Message, User.display_name)
            .join(User, Message.sender_id == User.id)
            .where(Message.id.in_(ids))
        )
    ).all()
    return {message.id: (message, name) for message, name in rows}


async def attachment_views(db, ids):
    if not ids:
        return {}
    rows = (
        await db.execute(
            select(
                MessageAttachment.message_id,
                MessageAttachment.filename,
                MessageAttachment.content_type,
                MessageAttachment.size,
            ).where(MessageAttachment.message_id.in_(ids))
        )
    ).all()
    return {
        mid: AttachmentView(filename=name, content_type=kind, size=size)
        for mid, name, kind, size in rows
    }


def view(
    message: Message,
    sender_name: str,
    status="sent",
    reactions=None,
    quotes=None,
    joined_at=0,
    attachments=None,
) -> MessageView:
    quote = (quotes or {}).get(message.reply_to_id)
    reply = None
    if quote:
        target, target_name = quote
        if target.conversation_id == message.conversation_id and target.created_at >= joined_at:
            reply = ReplyView(
                id=target.id,
                sender_id=target.sender_id,
                sender_name=target_name,
                body=target.body[:240],
                created_at=target.created_at,
            )
    return MessageView(
        id=message.id,
        conversation_id=message.conversation_id,
        sender_id=message.sender_id,
        sender_name=sender_name,
        client_message_id=message.client_message_id,
        body=message.body,
        created_at=message.created_at,
        status=status,
        reactions=reactions or [],
        reply_to=reply,
        reply_unavailable=message.reply_to_id is not None and reply is None,
        attachment=(attachments or {}).get(message.id),
    )


async def history(
    db: AsyncSession, owner_id: int, conversation_id: int, before_id: int | None, limit: int
) -> MessagePage:
    member = await require_member(db, owner_id, conversation_id)
    stmt = (
        select(Message, User.display_name)
        .join(User, Message.sender_id == User.id)
        .join(ConversationMember, ConversationMember.conversation_id == Message.conversation_id)
        .where(
            Message.conversation_id == conversation_id,
            ConversationMember.user_id == owner_id,
            ConversationMember.left_at.is_(None),
            Message.created_at >= ConversationMember.joined_at,
            ConversationMember.joined_at == member.joined_at,
        )
    )
    if before_id is not None:
        stmt = stmt.where(Message.id < before_id)
    rows = (await db.execute(stmt.order_by(Message.id.desc()).limit(limit + 1))).all()
    more = len(rows) > limit
    statuses = await message_statuses(db, [row.id for row, _ in rows[:limit]])
    reactions = await reaction_lists(db, [row.id for row, _ in rows[:limit]])
    quotes = await quoted_messages(db, [row for row, _ in rows[:limit]])
    attachments = await attachment_views(db, [row.id for row, _ in rows[:limit]])
    messages = [
        view(
            row,
            name,
            statuses.get(row.id, "sent"),
            reactions.get(row.id, []),
            quotes,
            member.joined_at,
            attachments,
        )
        for row, name in reversed(rows[:limit])
    ]
    return MessagePage(
        messages=messages,
        has_more=more,
        next_before_id=messages[0].id if more and messages else None,
    )


async def send_message(
    db: AsyncSession,
    owner_id: int,
    conversation_id: int,
    data: MessageCreate,
    maximum: int,
    attachment=None,
):
    member = await require_member(db, owner_id, conversation_id)
    if len(data.body) > maximum:
        raise DirectoryError(422, "Message exceeds the configured length limit")
    original_joined_at = member.joined_at
    now = utc_now_ms()
    if data.reply_to_id is not None:
        target = await db.scalar(
            select(Message).where(
                Message.id == data.reply_to_id,
                Message.conversation_id == conversation_id,
                Message.created_at >= original_joined_at,
            )
        )
        if target is None:
            raise DirectoryError(404, "Quoted message not found")
    result = await db.execute(
        insert(Message)
        .values(
            conversation_id=conversation_id,
            sender_id=owner_id,
            client_message_id=data.client_message_id,
            body=data.body,
            reply_to_id=data.reply_to_id,
            created_at=now,
        )
        .on_conflict_do_nothing(index_elements=["sender_id", "client_message_id"])
    )
    created = result.rowcount == 1
    # Recheck membership in the write transaction before committing.
    await db.refresh(member)
    if member.left_at is not None or member.joined_at != original_joined_at:
        await db.rollback()
        raise DirectoryError(404, "Conversation not found")
    row = (
        await db.execute(
            select(Message, User.display_name)
            .join(User, Message.sender_id == User.id)
            .where(
                Message.sender_id == owner_id, Message.client_message_id == data.client_message_id
            )
        )
    ).one()
    message, name = row
    if created:
        latest_join = await db.scalar(
            select(func.max(ConversationMember.joined_at)).where(
                ConversationMember.conversation_id == conversation_id,
                ConversationMember.left_at.is_(None),
            )
        )
        now = max(now, latest_join or 0)
        message.created_at = now
    if (
        message.conversation_id != conversation_id
        or message.body != data.body
        or message.reply_to_id != data.reply_to_id
        or message.created_at < member.joined_at
    ):
        await db.rollback()
        raise DirectoryError(409, "Message identifier already used for a different message")
    existing_attachment = await db.get(MessageAttachment, message.id)
    if created and attachment is not None:
        total = await db.scalar(select(func.coalesce(func.sum(MessageAttachment.size), 0)))
        if total + attachment["size"] > 100 * 1024 * 1024:
            await db.rollback()
            raise DirectoryError(507, "Attachment storage limit reached")
        db.add(MessageAttachment(message_id=message.id, **attachment))
    elif (existing_attachment is None) != (attachment is None) or (
        existing_attachment is not None
        and attachment is not None
        and (
            existing_attachment.digest != attachment["digest"]
            or existing_attachment.filename != attachment["filename"]
        )
    ):
        await db.rollback()
        raise DirectoryError(409, "Message identifier already used for a different attachment")
    if created:
        recipients = (
            await db.scalars(
                select(ConversationMember.user_id).where(
                    ConversationMember.conversation_id == conversation_id,
                    ConversationMember.user_id != owner_id,
                    ConversationMember.left_at.is_(None),
                )
            )
        ).all()
        db.add_all(
            MessageReceipt(message_id=message.id, recipient_id=recipient)
            for recipient in recipients
        )
        await db.execute(
            update(Conversation)
            .where(Conversation.id == conversation_id)
            .values(updated_at=func.max(Conversation.updated_at, now))
        )
    statuses = await message_statuses(db, [message.id])
    reactions = await reaction_lists(db, [message.id])
    quotes = await quoted_messages(db, [message])
    attachments = await attachment_views(db, [message.id])
    response = view(
        message,
        name,
        statuses.get(message.id, "sent"),
        reactions.get(message.id, []),
        quotes,
        member.joined_at,
        attachments,
    )
    await db.commit()
    return response, created

"""Durable, authorized message history and idempotent sends."""

from sqlalchemy import func, select, update
from sqlalchemy.dialects.sqlite import insert
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.base import utc_now_ms
from app.models import Conversation, ConversationMember, Message, MessageReceipt, User
from app.schemas.messaging import MessageCreate, MessagePage, MessageView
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


def view(message: Message, sender_name: str) -> MessageView:
    return MessageView(
        id=message.id,
        conversation_id=message.conversation_id,
        sender_id=message.sender_id,
        sender_name=sender_name,
        client_message_id=message.client_message_id,
        body=message.body,
        created_at=message.created_at,
    )


async def history(
    db: AsyncSession, owner_id: int, conversation_id: int, before_id: int | None, limit: int
) -> MessagePage:
    member = await require_member(db, owner_id, conversation_id)
    stmt = (
        select(Message, User.display_name)
        .join(User, Message.sender_id == User.id)
        .where(Message.conversation_id == conversation_id, Message.created_at >= member.joined_at)
    )
    if before_id is not None:
        stmt = stmt.where(Message.id < before_id)
    rows = (await db.execute(stmt.order_by(Message.id.desc()).limit(limit + 1))).all()
    more = len(rows) > limit
    messages = [view(row, name) for row, name in reversed(rows[:limit])]
    return MessagePage(
        messages=messages,
        has_more=more,
        next_before_id=messages[0].id if more and messages else None,
    )


async def send_message(
    db: AsyncSession, owner_id: int, conversation_id: int, data: MessageCreate, maximum: int
):
    member = await require_member(db, owner_id, conversation_id)
    if len(data.body) > maximum:
        raise DirectoryError(422, "Message exceeds the configured length limit")
    now = utc_now_ms()
    result = await db.execute(
        insert(Message)
        .values(
            conversation_id=conversation_id,
            sender_id=owner_id,
            client_message_id=data.client_message_id,
            body=data.body,
            created_at=now,
        )
        .on_conflict_do_nothing(index_elements=["sender_id", "client_message_id"])
    )
    created = result.rowcount == 1
    # Recheck membership in the write transaction before committing.
    await db.refresh(member)
    if member.left_at is not None:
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
    if (
        message.conversation_id != conversation_id
        or message.body != data.body
        or message.created_at < member.joined_at
    ):
        await db.rollback()
        raise DirectoryError(409, "Message identifier already used for a different message")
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
    response = view(message, name)
    await db.commit()
    return response, created

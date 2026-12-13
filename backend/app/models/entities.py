"""Original relational schema for application accounts and messaging."""

from sqlalchemy import (
    CheckConstraint,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, utc_now_ms


class User(Base):
    __tablename__ = "users"
    __table_args__ = (
        CheckConstraint(
            "(username IS NOT NULL AND length(trim(username)) > 0) OR "
            "(phone_number IS NOT NULL AND length(trim(phone_number)) > 0)",
            name="identifier_required",
        ),
        CheckConstraint("username IS NULL OR length(trim(username)) > 0", name="username_nonempty"),
        CheckConstraint(
            "phone_number IS NULL OR length(trim(phone_number)) > 0",
            name="phone_nonempty",
        ),
        CheckConstraint("length(trim(display_name)) > 0", name="display_name_nonempty"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str | None] = mapped_column(String(64, collation="NOCASE"), unique=True)
    phone_number: Mapped[str | None] = mapped_column(String(32), unique=True)
    display_name: Mapped[str] = mapped_column(String(100))
    avatar_url: Mapped[str | None] = mapped_column(Text)
    last_seen_at: Mapped[int | None] = mapped_column(Integer)
    created_at: Mapped[int] = mapped_column(Integer, default=utc_now_ms)


class UserSession(Base):
    __tablename__ = "sessions"
    __table_args__ = (
        CheckConstraint("length(token_hash) = 64", name="token_hash_length"),
        CheckConstraint("expires_at > created_at", name="expiry_after_creation"),
        CheckConstraint(
            "revoked_at IS NULL OR revoked_at >= created_at", name="revocation_after_creation"
        ),
        Index("ix_sessions_expires_at", "expires_at"),
        Index("ix_sessions_user_id", "user_id"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    created_at: Mapped[int] = mapped_column(Integer, default=utc_now_ms)
    expires_at: Mapped[int] = mapped_column(Integer)
    revoked_at: Mapped[int | None] = mapped_column(Integer)

    user: Mapped[User] = relationship(lazy="raise")


class Contact(Base):
    __tablename__ = "contacts"
    __table_args__ = (
        CheckConstraint("owner_id <> contact_user_id", name="no_self_contact"),
        Index("ix_contacts_contact_user_id", "contact_user_id"),
    )

    owner_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    contact_user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), primary_key=True
    )
    created_at: Mapped[int] = mapped_column(Integer, default=utc_now_ms)

    owner: Mapped[User] = relationship(foreign_keys=[owner_id], lazy="raise")
    contact_user: Mapped[User] = relationship(foreign_keys=[contact_user_id], lazy="raise")


class Conversation(Base):
    __tablename__ = "conversations"
    __table_args__ = (
        CheckConstraint("type IN ('direct', 'group')", name="valid_type"),
        CheckConstraint(
            "(type = 'direct' AND direct_key IS NOT NULL AND length(trim(direct_key)) > 0) OR "
            "(type = 'group' AND direct_key IS NULL AND name IS NOT NULL "
            "AND length(trim(name)) > 0)",
            name="valid_kind_fields",
        ),
        CheckConstraint("updated_at >= created_at", name="valid_activity_time"),
        Index("ix_conversations_updated_at", "updated_at"),
        Index("ix_conversations_created_by", "created_by"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    type: Mapped[str] = mapped_column(String(10))
    name: Mapped[str | None] = mapped_column(String(100))
    avatar_url: Mapped[str | None] = mapped_column(Text)
    direct_key: Mapped[str | None] = mapped_column(String(64), unique=True)
    created_by: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    created_at: Mapped[int] = mapped_column(Integer, default=utc_now_ms)
    updated_at: Mapped[int] = mapped_column(Integer, default=utc_now_ms)

    members: Mapped[list["ConversationMember"]] = relationship(
        back_populates="conversation", passive_deletes="all", lazy="raise"
    )
    messages: Mapped[list["Message"]] = relationship(
        back_populates="conversation", passive_deletes="all", lazy="raise"
    )


class ConversationMember(Base):
    __tablename__ = "conversation_members"
    __table_args__ = (
        CheckConstraint("role IN ('admin', 'member')", name="valid_role"),
        CheckConstraint("left_at IS NULL OR left_at >= joined_at", name="valid_membership_time"),
        Index("ix_conversation_members_user_id_left_at", "user_id", "left_at"),
    )

    conversation_id: Mapped[int] = mapped_column(
        ForeignKey("conversations.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), primary_key=True
    )
    role: Mapped[str] = mapped_column(String(10), default="member")
    joined_at: Mapped[int] = mapped_column(Integer, default=utc_now_ms)
    left_at: Mapped[int | None] = mapped_column(Integer)

    conversation: Mapped[Conversation] = relationship(back_populates="members", lazy="raise")
    user: Mapped[User] = relationship(lazy="raise")


class Message(Base):
    __tablename__ = "messages"
    __table_args__ = (
        UniqueConstraint("sender_id", "client_message_id"),
        CheckConstraint("length(trim(client_message_id)) > 0", name="client_id_nonempty"),
        CheckConstraint("length(trim(body)) > 0", name="body_nonempty"),
        Index("ix_messages_conversation_id_id", "conversation_id", "id"),
        {"sqlite_autoincrement": True},
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    conversation_id: Mapped[int] = mapped_column(ForeignKey("conversations.id", ondelete="CASCADE"))
    sender_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="RESTRICT"))
    client_message_id: Mapped[str] = mapped_column(String(64))
    body: Mapped[str] = mapped_column(Text)
    reply_to_id: Mapped[int | None] = mapped_column(ForeignKey("messages.id"))
    created_at: Mapped[int] = mapped_column(Integer, default=utc_now_ms)

    conversation: Mapped[Conversation] = relationship(back_populates="messages", lazy="raise")
    sender: Mapped[User] = relationship(lazy="raise")
    receipts: Mapped[list["MessageReceipt"]] = relationship(
        back_populates="message", passive_deletes="all", lazy="raise"
    )
    reactions: Mapped[list["MessageReaction"]] = relationship(
        back_populates="message", passive_deletes="all", lazy="raise"
    )


class MessageReceipt(Base):
    __tablename__ = "message_receipts"
    __table_args__ = (
        CheckConstraint(
            "read_at IS NULL OR (delivered_at IS NOT NULL AND read_at >= delivered_at)",
            name="read_requires_delivery",
        ),
        Index("ix_message_receipts_recipient_id_read_at", "recipient_id", "read_at"),
    )

    message_id: Mapped[int] = mapped_column(
        ForeignKey("messages.id", ondelete="CASCADE"), primary_key=True
    )
    recipient_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), primary_key=True
    )
    delivered_at: Mapped[int | None] = mapped_column(Integer)
    read_at: Mapped[int | None] = mapped_column(Integer)

    message: Mapped[Message] = relationship(back_populates="receipts", lazy="raise")
    recipient: Mapped[User] = relationship(lazy="raise")


class MessageReaction(Base):
    __tablename__ = "message_reactions"
    __table_args__ = (
        CheckConstraint("length(trim(emoji)) > 0", name="emoji_nonempty"),
        Index("ix_message_reactions_user_id", "user_id"),
    )

    message_id: Mapped[int] = mapped_column(
        ForeignKey("messages.id", ondelete="CASCADE"), primary_key=True
    )
    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="RESTRICT"), primary_key=True
    )
    emoji: Mapped[str] = mapped_column(String(32))
    created_at: Mapped[int] = mapped_column(Integer, default=utc_now_ms)

    message: Mapped[Message] = relationship(back_populates="reactions", lazy="raise")
    user: Mapped[User] = relationship(lazy="raise")


class MessageAttachment(Base):
    __tablename__ = "message_attachments"
    message_id: Mapped[int] = mapped_column(
        ForeignKey("messages.id", ondelete="CASCADE"), primary_key=True
    )
    filename: Mapped[str] = mapped_column(String(180))
    content_type: Mapped[str] = mapped_column(String(80))
    size: Mapped[int] = mapped_column(Integer)
    digest: Mapped[str] = mapped_column(String(64))
    content: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)

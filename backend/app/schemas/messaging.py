"""Persistent messaging contracts."""

from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class MessageCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    client_message_id: str = Field(min_length=8, max_length=64, pattern=r"^[A-Za-z0-9:_-]+$")
    body: str = Field(min_length=1, max_length=4000)
    reply_to_id: int | None = Field(default=None, gt=0, strict=True)

    @field_validator("body")
    @classmethod
    def validate_body(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Message cannot be blank")
        if "\x00" in value:
            raise ValueError("Message cannot contain null characters")
        return value


class ReactionView(BaseModel):
    user_id: int
    emoji: str


class ReplyView(BaseModel):
    id: int
    sender_id: int
    sender_name: str
    body: str
    created_at: int


class AttachmentView(BaseModel):
    filename: str
    content_type: str
    size: int


class MessageView(BaseModel):
    id: int
    conversation_id: int
    sender_id: int
    sender_name: str
    client_message_id: str
    body: str
    created_at: int
    status: Literal["sent", "delivered", "read"] = "sent"
    reactions: list[ReactionView] = Field(default_factory=list)
    reply_to: ReplyView | None = None
    reply_unavailable: bool = False
    attachment: AttachmentView | None = None


class MessagePage(BaseModel):
    messages: list[MessageView]
    next_before_id: int | None
    has_more: bool

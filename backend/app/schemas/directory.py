"""Public directory and conversation summary response contracts."""

from pydantic import BaseModel, ConfigDict, Field


class PublicUser(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    username: str | None
    display_name: str
    avatar_url: str | None
    last_seen_at: int | None


class ContactCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    user_id: int = Field(gt=0, strict=True)


class ContactView(BaseModel):
    user: PublicUser
    created_at: int


class DirectCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    contact_user_id: int = Field(gt=0, strict=True)


class MessagePreview(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    sender_id: int
    body: str
    created_at: int


class ConversationSummary(BaseModel):
    id: int
    type: str
    name: str | None
    avatar_url: str | None
    updated_at: int
    member_count: int
    joined_at: int
    direct_peer: PublicUser | None
    last_message: MessagePreview | None
    unread_count: int

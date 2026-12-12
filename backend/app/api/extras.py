"""Profile and reaction routes for the demo."""

from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import update
from sqlalchemy.dialects.sqlite import insert

from app.api.deps import CurrentUser, DBSession, require_trusted_origin
from app.db.base import utc_now_ms
from app.models import Message, MessageReaction
from app.schemas.auth import UserProfile
from app.services.directory_service import DirectoryError
from app.services.messaging_service import reaction_lists, require_member
from app.services.realtime_hub import hub
from app.services.realtime_service import members, peers

router = APIRouter(prefix="/api", tags=["profile and reactions"])
write = [Depends(require_trusted_origin)]


class ProfileUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    display_name: str = Field(min_length=1, max_length=100)
    avatar_url: str | None = Field(default=None, pattern=r"^/avatars/avatar-[1-6]\.svg$")

    @field_validator("display_name", mode="before")
    @classmethod
    def normalize(cls, value):
        if isinstance(value, str):
            if any(ord(c) < 32 or ord(c) == 127 for c in value):
                raise ValueError("Name must be one line")
            return value.strip()
        return value


class ReactionUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")
    emoji: Literal["👍", "❤️", "😂", "😮", "😢", "🙏"] | None


@router.patch("/users/me", response_model=UserProfile, dependencies=write)
async def profile(data: ProfileUpdate, current: CurrentUser, db: DBSession, response: Response):
    uid = current.user.id
    current.user.display_name = data.display_name
    current.user.avatar_url = data.avatar_url
    await db.commit()
    hub.publish(
        {uid} | await peers(db, uid), {"type": "profile.updated", "payload": {"user_id": uid}}
    )
    response.headers["Cache-Control"] = "no-store"
    return current.user


@router.patch("/messages/{mid}/reaction", dependencies=write)
async def reaction(mid: int, data: ReactionUpdate, current: CurrentUser, db: DBSession):
    uid = current.user.id
    # Serialize against group membership mutations before verifying history visibility.
    await db.execute(update(Message).where(Message.id == mid).values(body=Message.body))
    message = await db.get(Message, mid)
    if message is None:
        raise HTTPException(404, "Message not found")
    try:
        member = await require_member(db, uid, message.conversation_id)
    except DirectoryError:
        raise HTTPException(404, "Message not found") from None
    if message.created_at < member.joined_at:
        raise HTTPException(404, "Message not found")
    cid, created_at = message.conversation_id, message.created_at
    if data.emoji is None:
        existing = await db.get(MessageReaction, (mid, uid))
        if existing:
            await db.delete(existing)
    else:
        await db.execute(
            insert(MessageReaction)
            .values(message_id=mid, user_id=uid, emoji=data.emoji, created_at=utc_now_ms())
            .on_conflict_do_update(
                index_elements=["message_id", "user_id"],
                set_={"emoji": data.emoji, "created_at": utc_now_ms()},
            )
        )
    await db.commit()
    reactions = (await reaction_lists(db, [mid])).get(mid, [])
    payload = {
        "conversation_id": cid,
        "message_id": mid,
        "created_at": created_at,
        "reactions": [r.model_dump() for r in reactions],
    }
    hub.publish(
        await members(db, cid, created_at), {"type": "reaction.updated", "payload": payload}
    )
    return payload

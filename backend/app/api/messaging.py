"""Authorized persistent message history and send endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response

from app.api.deps import AppSettings, CurrentUser, DBSession, require_trusted_origin
from app.schemas.messaging import MessageCreate, MessagePage, MessageView
from app.services import messaging_service as service
from app.services.directory_service import DirectoryError
from app.services.realtime_service import publish_message

router = APIRouter(prefix="/api/conversations", tags=["messages"])


@router.get("/{conversation_id}/messages", response_model=MessagePage)
async def history(
    conversation_id: int,
    current: CurrentUser,
    db: DBSession,
    before_id: Annotated[int | None, Query(gt=0)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
):
    try:
        return await service.history(db, current.user.id, conversation_id, before_id, limit)
    except DirectoryError as error:
        raise HTTPException(status_code=error.status, detail=error.detail) from None


@router.post(
    "/{conversation_id}/messages",
    response_model=MessageView,
    dependencies=[Depends(require_trusted_origin)],
)
async def send(
    conversation_id: int,
    data: MessageCreate,
    current: CurrentUser,
    db: DBSession,
    settings: AppSettings,
    response: Response,
):
    try:
        item, created = await service.send_message(
            db, current.user.id, conversation_id, data, settings.max_message_length
        )
        if created:
            await publish_message(db, item)
        response.status_code = 201 if created else 200
        return item
    except DirectoryError as error:
        raise HTTPException(status_code=error.status, detail=error.detail) from None

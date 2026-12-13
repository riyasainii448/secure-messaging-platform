"""Authorized persistent message history and send endpoints."""

import json
from hashlib import sha256
from typing import Annotated
from urllib.parse import quote, unquote

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response
from pydantic import ValidationError
from sqlalchemy import select

from app.api.deps import AppSettings, CurrentUser, DBSession, require_trusted_origin
from app.models import ConversationMember, Message, MessageAttachment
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


MAX_ATTACHMENT = 5 * 1024 * 1024


def checked_file(name: str, content: bytes) -> str:
    # Only approved extensions; verify signatures instead of trusting browser MIME.
    suffix = name.rsplit(".", 1)[-1].lower()
    if suffix in ("jpg", "jpeg") and content.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if suffix == "png" and content.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if suffix == "webp" and content[:4] == b"RIFF" and content[8:12] == b"WEBP":
        return "image/webp"
    if suffix == "gif" and content[:6] in (b"GIF87a", b"GIF89a"):
        return "image/gif"
    if suffix == "pdf" and content.startswith(b"%PDF-"):
        return "application/octet-stream"
    if suffix in ("docx", "xlsx", "pptx") and content.startswith(b"PK\x03\x04"):
        return "application/octet-stream"
    if suffix in ("txt", "csv"):
        try:
            content.decode("utf-8")
            if b"\x00" not in content:
                return "application/octet-stream"
        except UnicodeDecodeError:
            pass
    raise HTTPException(415, "Unsupported or invalid file type")


@router.post(
    "/{conversation_id}/attachments",
    response_model=MessageView,
    dependencies=[Depends(require_trusted_origin)],
)
async def upload(
    conversation_id: int,
    request: Request,
    current: CurrentUser,
    db: DBSession,
    settings: AppSettings,
    response: Response,
):
    try:
        await service.require_member(db, current.user.id, conversation_id)
        raw = request.headers.get("x-attachment-metadata", "")
        if len(raw) > 12000:
            raise HTTPException(422, "Attachment metadata too long")
        try:
            meta = json.loads(unquote(raw))
            name = meta["filename"]
            caption = meta.get("caption", "")
            if (
                not isinstance(name, str)
                or not 1 <= len(name) <= 180
                or any(ord(c) < 32 or ord(c) == 127 or c in "/\\" for c in name)
                or name.startswith(".")
                or not isinstance(caption, str)
                or len(caption) > 500
            ):
                raise ValueError
            data = MessageCreate(
                client_message_id=meta["client_message_id"],
                body=caption.strip() or f"Attachment: {name}",
                reply_to_id=meta.get("reply_to_id"),
            )
        except (ValueError, TypeError, KeyError, ValidationError):
            raise HTTPException(
                422, "Invalid attachment name, caption or message identifier"
            ) from None
        if request.headers.get("content-type") != "application/octet-stream":
            raise HTTPException(415, "Expected binary attachment")
        size = request.headers.get("content-length")
        if size and (not size.isdigit() or int(size) > MAX_ATTACHMENT):
            raise HTTPException(413, "Maximum file size is 5 MB")
        content = bytearray()
        async for chunk in request.stream():
            if len(content) + len(chunk) > MAX_ATTACHMENT:
                raise HTTPException(413, "Maximum file size is 5 MB")
            content.extend(chunk)
        if not content:
            raise HTTPException(422, "Empty attachment")
        blob = bytes(content)
        kind = checked_file(name, blob)
        item, created = await service.send_message(
            db,
            current.user.id,
            conversation_id,
            data,
            settings.max_message_length,
            attachment={
                "filename": name,
                "content_type": kind,
                "size": len(blob),
                "digest": sha256(blob).hexdigest(),
                "content": blob,
            },
        )
        if created:
            await publish_message(db, item)
        response.status_code = 201 if created else 200
        return item
    except DirectoryError as error:
        raise HTTPException(error.status, error.detail) from None


@router.get("/{conversation_id}/attachments/{message_id}")
async def download(
    conversation_id: int, message_id: int, current: CurrentUser, db: DBSession, inline: bool = False
):
    row = (
        await db.execute(
            select(
                MessageAttachment.filename,
                MessageAttachment.content_type,
                MessageAttachment.content,
            )
            .join(Message, Message.id == MessageAttachment.message_id)
            .join(ConversationMember, ConversationMember.conversation_id == Message.conversation_id)
            .where(
                Message.id == message_id,
                Message.conversation_id == conversation_id,
                ConversationMember.user_id == current.user.id,
                ConversationMember.left_at.is_(None),
                Message.created_at >= ConversationMember.joined_at,
            )
        )
    ).one_or_none()
    if row is None:
        raise HTTPException(404, "Attachment not found")
    name, kind, content = row
    show = inline and kind.startswith("image/")
    return Response(
        content=content,
        media_type=kind if show else "application/octet-stream",
        headers={
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
            "Content-Disposition": f"{'inline' if show else 'attachment'}; filename*=UTF-8''{quote(name, safe='')}",
        },
    )

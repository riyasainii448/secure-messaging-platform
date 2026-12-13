"""Cookie-authenticated WebSocket and receipt mutations."""

import asyncio
import json
from collections import deque
from time import monotonic
from typing import Annotated, Literal

from fastapi import (
    APIRouter,
    Depends,
    HTTPException,
    Query,
    Request,
    Response,
    WebSocket,
    WebSocketDisconnect,
)
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import select

from app.api.deps import AppSettings, CurrentUser, DBSession, require_trusted_origin
from app.db.session import get_session_factory
from app.models import ConversationMember, Message, MessageReceipt, User
from app.schemas.messaging import MessageCreate, MessageView
from app.services import socket_tickets
from app.services.auth_service import SESSION_COOKIE, authenticate_hash, token_hash_if_valid
from app.services.directory_service import DirectoryError
from app.services.messaging_service import (
    attachment_views,
    quoted_messages,
    reaction_lists,
    require_member,
    send_message,
    view,
)
from app.services.realtime_hub import Connection, hub
from app.services.realtime_service import (
    announce_presence,
    mark_receipts,
    members,
    peers,
    publish_message,
)

router = APIRouter()


class ReceiptRequest(BaseModel):
    message_ids: list[Annotated[int, Field(gt=0)]] = Field(min_length=1, max_length=100)
    status: Literal["delivered", "read"]


@router.post("/api/conversations/{cid}/receipts", dependencies=[Depends(require_trusted_origin)])
async def receipts(cid: int, data: ReceiptRequest, current: CurrentUser, db: DBSession):
    try:
        return {
            "updated_ids": await mark_receipts(
                db, current.user.id, cid, data.message_ids, data.status
            )
        }
    except DirectoryError as error:
        raise HTTPException(error.status, error.detail) from None


@router.get("/api/messages/pending", response_model=list[MessageView])
async def pending(current: CurrentUser, db: DBSession, after_id: Annotated[int, Query(ge=0)] = 0):
    uid = current.user.id
    rows = (
        await db.execute(
            select(Message, User.display_name, ConversationMember.joined_at)
            .join(User, User.id == Message.sender_id)
            .join(MessageReceipt, MessageReceipt.message_id == Message.id)
            .join(ConversationMember, ConversationMember.conversation_id == Message.conversation_id)
            .where(
                MessageReceipt.recipient_id == uid,
                MessageReceipt.delivered_at.is_(None),
                ConversationMember.user_id == uid,
                ConversationMember.left_at.is_(None),
                Message.created_at >= ConversationMember.joined_at,
                Message.id > after_id,
            )
            .order_by(Message.id)
            .limit(100)
        )
    ).all()
    reactions = await reaction_lists(db, [message.id for message, _, _ in rows])
    quotes = await quoted_messages(db, [message for message, _, _ in rows])
    attachments = await attachment_views(db, [message.id for message, _, _ in rows])
    return [
        view(
            message,
            name,
            reactions=reactions.get(message.id, []),
            quotes=quotes,
            joined_at=joined,
            attachments=attachments,
        )
        for message, name, joined in rows
    ]


class TypingRequest(BaseModel):
    conversation_id: int = Field(gt=0)


class SocketSend(MessageCreate):
    conversation_id: int = Field(gt=0)


@router.post("/api/realtime/ticket", dependencies=[Depends(require_trusted_origin)])
async def realtime_ticket(request: Request, response: Response, current: CurrentUser):
    origin = request.headers.get("origin")
    session_hash = token_hash_if_valid(request.cookies.get(SESSION_COOKIE))
    if not origin or not session_hash:
        raise HTTPException(403, "Browser session required")
    ticket = socket_tickets.issue(session_hash, origin)
    if ticket is None:
        raise HTTPException(429, "Too many pending connections")
    response.headers["Cache-Control"] = "no-store"
    return {"ticket": ticket}


@router.websocket("/ws")
async def socket(ws: WebSocket, settings: AppSettings):
    origin = ws.headers.get("origin")
    same_origin = f"{'https' if ws.url.scheme == 'wss' else 'http'}://{ws.url.netloc}"
    if not origin or origin not in {*settings.browser_origins, same_origin}:
        await ws.close(code=1008)
        return
    factory = get_session_factory()
    protocols = ws.scope.get("subprotocols", [])
    offered = [p[len(socket_tickets.PREFIX):] for p in protocols if p.startswith(socket_tickets.PREFIX)]
    negotiated = None
    if offered:
        if len(offered) != 1 or socket_tickets.PROTOCOL not in protocols:
            await ws.close(code=1008)
            return
        session_hash = socket_tickets.consume(offered[0], origin)
        negotiated = socket_tickets.PROTOCOL
    else:
        session_hash = token_hash_if_valid(ws.cookies.get(SESSION_COOKIE))
    async with factory() as db:
        auth = await authenticate_hash(db, session_hash)
        if auth is None:
            await ws.close(code=1008)
            return
        uid = auth.user.id
        name = auth.user.display_name
    connection = Connection(uid)
    await ws.accept(subprotocol=negotiated)
    first = hub.add(connection)
    receive = asyncio.create_task(ws.receive())
    outgoing = asyncio.create_task(connection.queue.get())
    overflow = asyncio.create_task(connection.overflow.wait())
    typing: set[int] = set()
    incoming_times: deque[float] = deque()
    try:
        async with factory() as db:
            await ws.send_json(
                {
                    "type": "connection.ready",
                    "payload": {
                        "online_user_ids": sorted((await peers(db, uid)) & hub.connections.keys())
                    },
                }
            )
            if first:
                await announce_presence(db, uid, True)
        while True:
            done, _ = await asyncio.wait(
                {receive, outgoing, overflow}, timeout=5, return_when=asyncio.FIRST_COMPLETED
            )
            async with factory() as db:
                current_auth = await authenticate_hash(db, session_hash)
                if current_auth is None:
                    await ws.close(code=1008)
                    break
                if overflow in done:
                    await ws.close(code=1013)
                    break
                if outgoing in done:
                    event = outgoing.result()
                    outgoing = asyncio.create_task(connection.queue.get())
                    payload = event["payload"]
                    cid = payload.get("conversation_id")
                    if (
                        event["type"] == "profile.updated"
                        and payload["user_id"] != uid
                        and payload["user_id"] not in await peers(db, uid)
                    ):
                        event = None
                    elif cid and event["type"] == "group.updated":
                        member = await db.scalar(
                            select(ConversationMember).where(
                                ConversationMember.conversation_id == cid,
                                ConversationMember.user_id == uid,
                                ConversationMember.left_at.is_(None),
                            )
                        )
                        event = {
                            "type": "group.updated",
                            "payload": {"conversation_id": cid, "active": member is not None},
                        }
                    elif cid:
                        member = await db.scalar(
                            select(ConversationMember).where(
                                ConversationMember.conversation_id == cid,
                                ConversationMember.user_id == uid,
                                ConversationMember.left_at.is_(None),
                            )
                        )
                        if (
                            member is None
                            or payload.get("created_at", member.joined_at) < member.joined_at
                        ):
                            event = None
                        elif event["type"] == "message.new":
                            quote = payload.get("reply_to")
                            if quote and quote["created_at"] < member.joined_at:
                                # Never mutate the shared hub event or leak earlier group history.
                                event = {
                                    "type": "message.new",
                                    "payload": {
                                        **payload,
                                        "reply_to": None,
                                        "reply_unavailable": True,
                                    },
                                }
                    elif event["type"] == "presence.updated" and payload[
                        "user_id"
                    ] not in await peers(db, uid):
                        event = None
                    if event:
                        await asyncio.wait_for(ws.send_json(event), timeout=5)
                if receive not in done:
                    continue
                frame = receive.result()
                if frame["type"] == "websocket.disconnect":
                    break
                receive = asyncio.create_task(ws.receive())
                raw = frame.get("text")
                if not isinstance(raw, str):
                    await ws.close(code=1003)
                    break
                now = monotonic()
                while incoming_times and now - incoming_times[0] >= 10:
                    incoming_times.popleft()
                if len(incoming_times) >= 120:
                    await ws.close(code=1008)
                    break
                incoming_times.append(now)
                if len(raw.encode("utf-8")) > 16000:
                    await ws.close(code=1009)
                    break
                try:
                    event = json.loads(raw)
                    if not isinstance(event, dict) or not isinstance(
                        event.get("payload", {}), dict
                    ):
                        raise TypeError
                    kind, payload = event.get("type"), event.get("payload", {})
                    if kind in ("typing.start", "typing.stop"):
                        cid = TypingRequest.model_validate(payload).conversation_id
                        await require_member(db, uid, cid)
                        if kind == "typing.start":
                            typing.add(cid)
                        else:
                            typing.discard(cid)
                        hub.publish(
                            set(await members(db, cid)) - {uid},
                            {
                                "type": "typing.updated",
                                "payload": {
                                    "conversation_id": cid,
                                    "user_id": uid,
                                    "name": current_auth.user.display_name,
                                    "typing": kind == "typing.start",
                                },
                            },
                        )
                    elif kind in ("message.delivered", "message.read"):
                        cid = TypingRequest.model_validate(payload).conversation_id
                        data = ReceiptRequest(
                            message_ids=payload.get("message_ids"), status=kind.split(".")[1]
                        )
                        await mark_receipts(db, uid, cid, data.message_ids, data.status)
                    elif kind == "message.send":
                        data = SocketSend.model_validate(payload)
                        message, created = await send_message(
                            db,
                            uid,
                            data.conversation_id,
                            MessageCreate(
                                body=data.body,
                                client_message_id=data.client_message_id,
                                reply_to_id=data.reply_to_id,
                            ),
                            settings.max_message_length,
                        )
                        if created:
                            await publish_message(db, message)
                        await ws.send_json({"type": "message.ack", "payload": message.model_dump()})
                    elif kind == "presence.get":
                        await ws.send_json(
                            {
                                "type": "presence.snapshot",
                                "payload": {
                                    "online_user_ids": sorted(
                                        (await peers(db, uid)) & hub.connections.keys()
                                    )
                                },
                            }
                        )
                    elif kind == "ping":
                        await ws.send_json({"type": "pong", "payload": {}})
                    else:
                        raise ValueError
                except (TypeError, ValueError, ValidationError, DirectoryError):
                    await ws.send_json(
                        {"type": "error", "payload": {"detail": "Invalid or unauthorized event"}}
                    )
    except (WebSocketDisconnect, asyncio.TimeoutError):
        pass
    finally:
        for task in (receive, outgoing, overflow):
            task.cancel()
        await asyncio.gather(receive, outgoing, overflow, return_exceptions=True)
        last = hub.remove(connection)
        async with factory() as db:
            for cid in typing:
                hub.publish(
                    set(await members(db, cid)) - {uid},
                    {
                        "type": "typing.updated",
                        "payload": {
                            "conversation_id": cid,
                            "user_id": uid,
                            "name": name,
                            "typing": False,
                        },
                    },
                )
            if last:
                await announce_presence(db, uid, False)

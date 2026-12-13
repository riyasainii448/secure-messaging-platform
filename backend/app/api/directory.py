"""Authenticated contacts and conversation discovery endpoints."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Response

from app.api.deps import CurrentUser, DBSession, require_trusted_origin
from app.schemas.directory import (
    ContactCreate,
    ContactView,
    ConversationSummary,
    DirectCreate,
    PublicUser,
)
from app.services import directory_service as service

router = APIRouter(prefix="/api", tags=["contacts and conversations"])
Limit = Annotated[int, Query(ge=1, le=100)]
Offset = Annotated[int, Query(ge=0)]
Search = Annotated[str | None, Query(max_length=100)]


def fail(error: service.DirectoryError):
    raise HTTPException(status_code=error.status, detail=error.detail) from None


@router.get("/users/search", response_model=list[PublicUser])
async def search_users(
    current: CurrentUser,
    db: DBSession,
    q: Annotated[str, Query(min_length=1, max_length=100)],
    limit: Limit = 20,
):
    try:
        return await service.search_users(db, current.user.id, q, limit)
    except service.DirectoryError as error:
        fail(error)


@router.get("/contacts", response_model=list[ContactView])
async def contacts(
    current: CurrentUser, db: DBSession, q: Search = None, limit: Limit = 50, offset: Offset = 0
):
    try:
        return await service.list_contacts(db, current.user.id, q, limit, offset)
    except service.DirectoryError as error:
        fail(error)


@router.post(
    "/contacts",
    response_model=ContactView,
    status_code=201,
    dependencies=[Depends(require_trusted_origin)],
)
async def add_contact(data: ContactCreate, current: CurrentUser, db: DBSession):
    try:
        return await service.add_contact(db, current.user.id, data.user_id)
    except service.DirectoryError as error:
        fail(error)


@router.delete(
    "/contacts/{user_id}",
    status_code=204,
    response_class=Response,
    dependencies=[Depends(require_trusted_origin)],
)
async def remove_contact(user_id: int, current: CurrentUser, db: DBSession):
    await service.remove_contact(db, current.user.id, user_id)
    return Response(status_code=204)


@router.get("/conversations", response_model=list[ConversationSummary])
async def conversations(
    current: CurrentUser, db: DBSession, q: Search = None, limit: Limit = 50, offset: Offset = 0
):
    try:
        return await service.conversation_summaries(db, current.user.id, q, limit, offset)
    except service.DirectoryError as error:
        fail(error)


@router.post(
    "/conversations/direct",
    response_model=ConversationSummary,
    dependencies=[Depends(require_trusted_origin)],
)
async def create_direct(
    data: DirectCreate, current: CurrentUser, db: DBSession, response: Response
):
    try:
        summary, created = await service.get_or_create_direct(
            db, current.user.id, data.contact_user_id
        )
        response.status_code = 201 if created else 200
        return summary
    except service.DirectoryError as error:
        fail(error)


@router.post(
    "/conversations/self",
    response_model=ConversationSummary,
    dependencies=[Depends(require_trusted_origin)],
)
async def create_self(current: CurrentUser, db: DBSession, response: Response):
    try:
        summary, created = await service.get_or_create_self(db, current.user.id)
        response.status_code = 201 if created else 200
        return summary
    except service.DirectoryError as error:
        fail(error)


@router.get("/conversations/{conversation_id}", response_model=ConversationSummary)
async def get_conversation(conversation_id: int, current: CurrentUser, db: DBSession):
    try:
        return await service.get_conversation(db, current.user.id, conversation_id)
    except service.DirectoryError as error:
        fail(error)

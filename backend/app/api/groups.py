"""Group routes. All writes require the existing trusted Origin and session."""

from fastapi import APIRouter, Depends, HTTPException, Response

from app.api.deps import CurrentUser, DBSession, require_trusted_origin
from app.schemas.directory import ConversationSummary
from app.schemas.groups import GroupCreate, GroupMember, GroupName, MemberAdd, MemberRole
from app.services import group_service as service
from app.services.directory_service import DirectoryError

router = APIRouter(prefix="/api/conversations", tags=["groups"])
write = [Depends(require_trusted_origin)]


def fail(error):
    raise HTTPException(error.status, error.detail) from None


@router.post("/groups", status_code=201, response_model=ConversationSummary, dependencies=write)
async def create(data: GroupCreate, current: CurrentUser, db: DBSession):
    try:
        return await service.create(db, current.user.id, data)
    except DirectoryError as e:
        fail(e)


@router.patch("/{cid}", response_model=ConversationSummary, dependencies=write)
async def rename(cid: int, data: GroupName, current: CurrentUser, db: DBSession):
    try:
        return await service.rename(db, current.user.id, cid, data.name)
    except DirectoryError as e:
        fail(e)


@router.get("/{cid}/members", response_model=list[GroupMember])
async def roster(cid: int, current: CurrentUser, db: DBSession):
    try:
        return await service.roster(db, current.user.id, cid)
    except DirectoryError as e:
        fail(e)


@router.post("/{cid}/members", response_model=list[GroupMember], dependencies=write)
async def add(cid: int, data: MemberAdd, current: CurrentUser, db: DBSession):
    try:
        return await service.add(db, current.user.id, cid, data.user_id)
    except DirectoryError as e:
        fail(e)


@router.patch("/{cid}/members/{target}", response_model=list[GroupMember], dependencies=write)
async def role(cid: int, target: int, data: MemberRole, current: CurrentUser, db: DBSession):
    try:
        return await service.role(db, current.user.id, cid, target, data.role)
    except DirectoryError as e:
        fail(e)


@router.delete(
    "/{cid}/members/{target}", status_code=204, response_class=Response, dependencies=write
)
async def remove(cid: int, target: int, current: CurrentUser, db: DBSession):
    try:
        await service.remove(db, current.user.id, cid, target)
        return Response(status_code=204)
    except DirectoryError as e:
        fail(e)

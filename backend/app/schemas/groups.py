"""Validated group-management contracts."""

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.directory import PublicUser

UserId = Annotated[int, Field(gt=0, strict=True)]


class GroupName(BaseModel):
    model_config = ConfigDict(extra="forbid")
    name: str = Field(min_length=1, max_length=100)

    @field_validator("name", mode="before")
    @classmethod
    def normalize(cls, value):
        if isinstance(value, str):
            if any(ord(c) < 32 or ord(c) == 127 for c in value):
                raise ValueError("Group name must be one line")
            return value.strip()
        return value


class GroupCreate(GroupName):
    member_ids: list[UserId] = Field(min_length=1, max_length=49)

    @field_validator("member_ids")
    @classmethod
    def unique(cls, value):
        if len(set(value)) != len(value):
            raise ValueError("Duplicate group members")
        return value


class MemberAdd(BaseModel):
    model_config = ConfigDict(extra="forbid")
    user_id: UserId


class MemberRole(BaseModel):
    model_config = ConfigDict(extra="forbid")
    role: Literal["admin", "member"]


class GroupMember(BaseModel):
    user: PublicUser
    role: Literal["admin", "member"]
    joined_at: int

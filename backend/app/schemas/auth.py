"""Validated request and response contracts for demo authentication."""

import re

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class Identifier(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: str | None = Field(
        default=None, min_length=3, max_length=64, pattern=r"^[a-z0-9][a-z0-9_.-]*$"
    )
    phone_number: str | None = Field(default=None, pattern=r"^\+[1-9][0-9]{7,14}$")

    @field_validator("username", mode="before")
    @classmethod
    def normalize_username(cls, value):
        return value.strip().lower() if isinstance(value, str) else value

    @field_validator("phone_number", mode="before")
    @classmethod
    def normalize_phone(cls, value):
        if not isinstance(value, str):
            return value
        return re.sub(r"[ ()-]", "", value.strip())


class Registration(Identifier):
    otp: str = Field(pattern=r"^[0-9]{6}$")
    display_name: str = Field(min_length=1, max_length=100)
    avatar_url: str | None = Field(
        default=None,
        max_length=100,
        pattern=r"^/avatars/[A-Za-z0-9_-]{1,64}\.(svg|png|webp|jpg|jpeg)$",
    )

    @field_validator("display_name", mode="before")
    @classmethod
    def normalize_name(cls, value):
        if isinstance(value, str):
            if any(ord(char) < 32 or ord(char) == 127 for char in value):
                raise ValueError("Display name must be one line")
            return value.strip()
        return value

    @model_validator(mode="after")
    def require_identifier(self) -> "Registration":
        if self.username is None and self.phone_number is None:
            raise ValueError("Provide a username or international phone number")
        return self


class Login(Identifier):
    otp: str = Field(pattern=r"^[0-9]{6}$")

    @model_validator(mode="after")
    def exactly_one_identifier(self) -> "Login":
        if (self.username is None) == (self.phone_number is None):
            raise ValueError("Provide exactly one login identifier")
        return self


class UserProfile(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str | None
    phone_number: str | None
    display_name: str
    avatar_url: str | None
    last_seen_at: int | None
    created_at: int

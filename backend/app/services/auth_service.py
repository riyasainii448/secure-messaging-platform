"""Demo identity verification and persistent, revocable opaque sessions."""

import hashlib
import re
import secrets
from dataclasses import dataclass

from sqlalchemy import or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.db.base import utc_now_ms
from app.models import User, UserSession
from app.schemas.auth import Identifier, Login, Registration

SESSION_COOKIE = "smp_session"
TOKEN_PATTERN = re.compile(r"^[A-Za-z0-9_-]{43}$")


class InvalidCredentials(Exception):
    """Missing or invalid demo verification credentials."""


class DuplicateIdentity(Exception):
    """A registered identifier already belongs to a user."""


@dataclass(frozen=True)
class AuthContext:
    user: User
    session_id: int
    expires_at: int


def hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("ascii")).hexdigest()


def token_hash_if_valid(token: str | None) -> str | None:
    return hash_token(token) if token and TOKEN_PATTERN.fullmatch(token) else None


def verify_demo_otp(otp: str, settings: Settings) -> None:
    if not secrets.compare_digest(otp, settings.demo_otp):
        raise InvalidCredentials


async def find_user(db: AsyncSession, identity: Identifier) -> User | None:
    conditions = []
    if identity.username is not None:
        conditions.append(User.username == identity.username)
    if identity.phone_number is not None:
        conditions.append(User.phone_number == identity.phone_number)
    if not conditions:
        return None
    return (await db.scalars(select(User).where(or_(*conditions)))).first()


async def revoke_session(db: AsyncSession, token: str | None) -> None:
    token_hash = token_hash_if_valid(token)
    if token_hash is None:
        return
    await db.execute(
        update(UserSession)
        .where(UserSession.token_hash == token_hash, UserSession.revoked_at.is_(None))
        .values(revoked_at=utc_now_ms())
    )


async def create_session(
    db: AsyncSession, user_id: int, settings: Settings, previous_token: str | None
) -> str:
    # Replace only the current browser's session, preserving other independent logins.
    await revoke_session(db, previous_token)
    token = secrets.token_urlsafe(32)
    now = utc_now_ms()
    db.add(
        UserSession(
            user_id=user_id,
            token_hash=hash_token(token),
            created_at=now,
            expires_at=now + settings.session_ttl_seconds * 1000,
        )
    )
    return token


async def register(
    db: AsyncSession, data: Registration, settings: Settings, previous_token: str | None
) -> tuple[User, str]:
    verify_demo_otp(data.otp, settings)
    user = User(
        username=data.username,
        phone_number=data.phone_number,
        display_name=data.display_name,
        avatar_url=data.avatar_url,
    )
    db.add(user)
    try:
        await db.flush()
        token = await create_session(db, user.id, settings, previous_token)
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        # Check the unique identity after rollback so simultaneous registrations cannot race.
        if await find_user(db, data) is not None:
            raise DuplicateIdentity from exc
        raise
    return user, token


async def login(
    db: AsyncSession, data: Login, settings: Settings, previous_token: str | None
) -> tuple[User, str]:
    verify_demo_otp(data.otp, settings)
    user = await find_user(db, data)
    if user is None:
        raise InvalidCredentials
    token = await create_session(db, user.id, settings, previous_token)
    await db.commit()
    return user, token


async def authenticate(db: AsyncSession, token: str | None) -> AuthContext | None:
    return await authenticate_hash(db, token_hash_if_valid(token))


async def authenticate_hash(db: AsyncSession, token_hash: str | None) -> AuthContext | None:
    if token_hash is None:
        return None
    row = (
        await db.execute(
            select(UserSession, User)
            .join(User, UserSession.user_id == User.id)
            .where(
                UserSession.token_hash == token_hash,
                UserSession.revoked_at.is_(None),
                UserSession.expires_at > utc_now_ms(),
            )
        )
    ).one_or_none()
    if row is None:
        return None
    session, user = row
    return AuthContext(user=user, session_id=session.id, expires_at=session.expires_at)

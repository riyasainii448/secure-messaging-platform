"""Reusable authentication and browser-origin dependencies."""

from typing import Annotated

from fastapi import Depends, HTTPException, Request
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings, get_settings
from app.db.session import get_db_session
from app.services.auth_service import SESSION_COOKIE, AuthContext, authenticate

DBSession = Annotated[AsyncSession, Depends(get_db_session)]
AppSettings = Annotated[Settings, Depends(get_settings)]


async def require_current_user(request: Request, db: DBSession) -> AuthContext:
    auth = await authenticate(db, request.cookies.get(SESSION_COOKIE))
    if auth is None:
        raise HTTPException(
            status_code=401, detail="Authentication required", headers={"Cache-Control": "no-store"}
        )
    return auth


CurrentUser = Annotated[AuthContext, Depends(require_current_user)]


async def require_trusted_origin(request: Request, settings: AppSettings) -> None:
    """Reject cross-origin writes and require Origin for cookie-authenticated writes."""
    origin = request.headers.get("origin")
    if origin is None and SESSION_COOKIE not in request.cookies:
        # Allows command-line clients to perform unauthenticated demo login/register.
        return
    same_origin = f"{request.url.scheme}://{request.url.netloc}"
    if not origin or origin == "null" or origin not in {*settings.browser_origins, same_origin}:
        raise HTTPException(
            status_code=403,
            detail="Untrusted request origin",
            headers={"Cache-Control": "no-store"},
        )

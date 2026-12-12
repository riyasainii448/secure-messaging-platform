"""HTTP endpoints for demonstration registration, login and logout."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status

from app.api.deps import AppSettings, CurrentUser, DBSession, require_trusted_origin
from app.core.config import Settings
from app.core.rate_limit import AuthRateLimiter, get_auth_limiter
from app.schemas.auth import Login, Registration, UserProfile
from app.services import auth_service
from app.services.auth_service import SESSION_COOKIE

router = APIRouter(prefix="/api/auth", tags=["authentication"])
RateLimiter = Annotated[AuthRateLimiter, Depends(get_auth_limiter)]


def secure_cookie(settings: Settings) -> bool:
    return settings.app_env.lower() not in {"development", "test"}


def set_session_cookie(response: Response, token: str, settings: Settings) -> None:
    response.headers["Cache-Control"] = "no-store"
    response.set_cookie(
        key=SESSION_COOKIE,
        value=token,
        max_age=settings.session_ttl_seconds,
        httponly=True,
        secure=secure_cookie(settings),
        samesite="lax",
        path="/",
    )


def check_rate_limit(request: Request, limiter: AuthRateLimiter) -> None:
    host = request.client.host if request.client else "unknown"
    if not limiter.allow(host):
        raise HTTPException(
            status_code=429,
            detail="Too many authentication attempts",
            headers={"Retry-After": str(limiter.window_seconds), "Cache-Control": "no-store"},
        )


def credential_error() -> HTTPException:
    return HTTPException(
        status_code=401, detail="Invalid demo credentials", headers={"Cache-Control": "no-store"}
    )


@router.post(
    "/register",
    response_model=UserProfile,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_trusted_origin)],
)
async def register(
    data: Registration,
    request: Request,
    response: Response,
    db: DBSession,
    settings: AppSettings,
    limiter: RateLimiter,
):
    check_rate_limit(request, limiter)
    try:
        user, token = await auth_service.register(
            db, data, settings, request.cookies.get(SESSION_COOKIE)
        )
    except auth_service.InvalidCredentials:
        raise credential_error() from None
    except auth_service.DuplicateIdentity:
        raise HTTPException(
            status_code=409,
            detail="Identifier is already registered",
            headers={"Cache-Control": "no-store"},
        ) from None
    set_session_cookie(response, token, settings)
    return user


@router.post("/login", response_model=UserProfile, dependencies=[Depends(require_trusted_origin)])
async def login(
    data: Login,
    request: Request,
    response: Response,
    db: DBSession,
    settings: AppSettings,
    limiter: RateLimiter,
):
    check_rate_limit(request, limiter)
    try:
        user, token = await auth_service.login(
            db, data, settings, request.cookies.get(SESSION_COOKIE)
        )
    except auth_service.InvalidCredentials:
        raise credential_error() from None
    set_session_cookie(response, token, settings)
    return user


@router.get("/me", response_model=UserProfile)
async def me(response: Response, current: CurrentUser):
    response.headers["Cache-Control"] = "no-store"
    return current.user


@router.post(
    "/logout",
    status_code=status.HTTP_204_NO_CONTENT,
    response_class=Response,
    dependencies=[Depends(require_trusted_origin)],
)
async def logout(request: Request, db: DBSession, settings: AppSettings):
    await auth_service.revoke_session(db, request.cookies.get(SESSION_COOKIE))
    await db.commit()
    response = Response(status_code=204, headers={"Cache-Control": "no-store"})
    response.delete_cookie(
        key=SESSION_COOKIE, path="/", httponly=True, secure=secure_cookie(settings), samesite="lax"
    )
    return response

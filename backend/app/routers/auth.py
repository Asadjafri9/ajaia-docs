import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth import create_access_token, get_current_user, hash_password, verify_password
from app.config import get_settings
from app.database import get_db
from app.models import User
from app.schemas import (
    AuthProvidersResponse,
    GoogleAuthRequest,
    LoginRequest,
    LoginResponse,
    SignInRequest,
    SignUpRequest,
    UserOut,
)

router = APIRouter(prefix="/api", tags=["auth"])

AVATAR_PALETTE = [
    "#1A1918",
    "#C45335",
    "#3D6354",
    "#7A6352",
    "#4A5568",
    "#6B4E3D",
]


def _pick_avatar_color(email: str) -> str:
    index = sum(ord(ch) for ch in email) % len(AVATAR_PALETTE)
    return AVATAR_PALETTE[index]


def _derive_display_name(email: str, provided_name: str | None) -> str:
    if provided_name and provided_name.strip():
        return provided_name.strip()[:120]
    local_part = email.split("@", 1)[0]
    cleaned = local_part.replace(".", " ").replace("_", " ").replace("-", " ").strip()
    return (cleaned.title() or "Workspace User")[:120]


def _issue_login_response(user: User) -> LoginResponse:
    token = create_access_token(user.id)
    return LoginResponse(
        access_token=token,
        token_type="bearer",
        user=UserOut.model_validate(user),
    )


@router.get("/users", response_model=list[UserOut])
def list_users(db: Session = Depends(get_db)) -> list[UserOut]:
    users = db.scalars(select(User).order_by(User.created_at.asc(), User.name.asc())).all()
    return [UserOut.model_validate(user) for user in users]


@router.get("/auth/providers", response_model=AuthProvidersResponse)
def get_auth_providers() -> AuthProvidersResponse:
    settings = get_settings()
    supabase_url = settings.SUPABASE_URL.rstrip("/") if settings.SUPABASE_URL else None
    google_client_id = settings.GOOGLE_CLIENT_ID.strip() if settings.GOOGLE_CLIENT_ID else None
    supabase_google_enabled = False

    if supabase_url and settings.SUPABASE_ANON_KEY:
        try:
            resp = httpx.get(
                f"{supabase_url}/auth/v1/settings",
                headers={"apikey": settings.SUPABASE_ANON_KEY},
                timeout=3.0,
            )
            if resp.status_code == 200:
                external = resp.json().get("external", {})
                supabase_google_enabled = bool(external.get("google"))
        except Exception:
            supabase_google_enabled = False

    return AuthProvidersResponse(
        google_enabled=bool(supabase_google_enabled or google_client_id),
        supabase_url=supabase_url if supabase_google_enabled else None,
        google_client_id=google_client_id,
    )


@router.post("/auth/signup", response_model=LoginResponse, status_code=status.HTTP_201_CREATED)
def sign_up(payload: SignUpRequest, db: Session = Depends(get_db)) -> LoginResponse:
    existing = db.scalar(select(User).where(func.lower(User.email) == payload.email))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists. Please sign in instead.",
        )

    user = User(
        email=payload.email,
        name=payload.name[:120],
        avatar_color=_pick_avatar_color(payload.email),
        password_hash=hash_password(payload.password),
        auth_provider="email",
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return _issue_login_response(user)


@router.post("/auth/signin", response_model=LoginResponse)
def sign_in(payload: SignInRequest, db: Session = Depends(get_db)) -> LoginResponse:
    user = db.scalar(select(User).where(func.lower(User.email) == payload.email))
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    if not user.password_hash:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="This account uses one-click demo login or Google sign-in.",
        )

    if not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    return _issue_login_response(user)


@router.post("/auth/login", response_model=LoginResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> LoginResponse:
    """Quick demo / account-switcher endpoint (requires password if user set one)."""
    user = db.scalar(select(User).where(func.lower(User.email) == payload.email))
    if user is None:
        user = User(
            email=payload.email,
            name=_derive_display_name(payload.email, payload.name),
            avatar_color=_pick_avatar_color(payload.email),
            auth_provider="demo",
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    elif user.password_hash is not None:
        if not payload.password or not verify_password(payload.password, user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Password required for this account. Use Sign in with email and password.",
            )

    return _issue_login_response(user)


@router.post("/auth/google", response_model=LoginResponse)
def google_login(payload: GoogleAuthRequest, db: Session = Depends(get_db)) -> LoginResponse:
    settings = get_settings()
    verified_email: str | None = None
    verified_name: str | None = None

    if payload.supabase_access_token:
        if not settings.SUPABASE_URL or not settings.SUPABASE_ANON_KEY:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Supabase Auth is not configured on the server.",
            )
        supabase_url = settings.SUPABASE_URL.rstrip("/")
        try:
            resp = httpx.get(
                f"{supabase_url}/auth/v1/user",
                headers={
                    "apikey": settings.SUPABASE_ANON_KEY,
                    "Authorization": f"Bearer {payload.supabase_access_token}",
                },
                timeout=8.0,
            )
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to verify Google session with Supabase.",
            ) from exc

        if resp.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired Google session.",
            )
        data = resp.json()
        verified_email = str(data.get("email") or "").strip().lower() or None
        meta = data.get("user_metadata") or {}
        verified_name = meta.get("full_name") or meta.get("name")
    elif payload.google_credential:
        if not settings.GOOGLE_CLIENT_ID:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Google Client ID is not configured on the server.",
            )
        try:
            resp = httpx.get(
                "https://oauth2.googleapis.com/tokeninfo",
                params={"id_token": payload.google_credential},
                timeout=8.0,
            )
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="Failed to verify Google credential.",
            ) from exc

        if resp.status_code != 200:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid Google credential.",
            )
        info = resp.json()
        if info.get("aud") != settings.GOOGLE_CLIENT_ID or str(info.get("email_verified")).lower() != "true":
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Google account email is not verified for this application.",
            )
        verified_email = str(info.get("email") or "").strip().lower() or None
        verified_name = info.get("name")
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Missing Google authentication token.",
        )

    if not verified_email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Google account did not provide a verified email address.",
        )

    user = db.scalar(select(User).where(func.lower(User.email) == verified_email))
    if user is None:
        user = User(
            email=verified_email,
            name=_derive_display_name(verified_email, verified_name),
            avatar_color=_pick_avatar_color(verified_email),
            auth_provider="google",
        )
        db.add(user)
        db.commit()
        db.refresh(user)

    return _issue_login_response(user)


@router.get("/auth/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)) -> UserOut:
    return UserOut.model_validate(current_user)

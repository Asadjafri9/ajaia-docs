from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.auth import create_access_token, get_current_user
from app.database import get_db
from app.models import User
from app.schemas import LoginRequest, LoginResponse, UserOut

router = APIRouter(prefix="/api", tags=["auth"])

AVATAR_PALETTE = [
    "#2563EB",
    "#059669",
    "#7C3AED",
    "#D97706",
    "#DC2626",
    "#0891B2",
    "#4F46E5",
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


@router.get("/users", response_model=list[UserOut])
def list_users(db: Session = Depends(get_db)) -> list[UserOut]:
    users = db.scalars(select(User).order_by(User.created_at.asc(), User.name.asc())).all()
    return [UserOut.model_validate(user) for user in users]


@router.post("/auth/login", response_model=LoginResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)) -> LoginResponse:
    user = db.scalar(select(User).where(func.lower(User.email) == payload.email))
    if user is None:
        user = User(
            email=payload.email,
            name=_derive_display_name(payload.email, payload.name),
            avatar_color=_pick_avatar_color(payload.email),
        )
        db.add(user)
        db.commit()
        db.refresh(user)

    token = create_access_token(user.id)
    return LoginResponse(
        access_token=token,
        token_type="bearer",
        user=UserOut.model_validate(user),
    )


@router.get("/auth/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)) -> UserOut:
    return UserOut.model_validate(current_user)

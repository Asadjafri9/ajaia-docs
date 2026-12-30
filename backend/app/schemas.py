from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, field_validator


def _normalize_email(value: str) -> str:
    email = value.strip().lower()
    if not email or "@" not in email or email.startswith("@") or email.endswith("@"):
        raise ValueError("Please provide a valid email address")
    local, _, domain = email.partition("@")
    if not local or "." not in domain or domain.startswith(".") or domain.endswith("."):
        raise ValueError("Please provide a valid email address")
    return email


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    email: str
    name: str
    avatar_color: str
    auth_provider: str = "demo"


class LoginRequest(BaseModel):
    email: str
    name: str | None = Field(default=None, max_length=120)
    password: str | None = Field(default=None, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        return _normalize_email(v)


class SignUpRequest(BaseModel):
    email: str
    name: str = Field(..., min_length=1, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        return _normalize_email(v)

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Display name is required")
        return cleaned


class SignInRequest(BaseModel):
    email: str
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        return _normalize_email(v)


class GoogleAuthRequest(BaseModel):
    supabase_access_token: str | None = None
    google_credential: str | None = None


class AuthProvidersResponse(BaseModel):
    google_enabled: bool
    supabase_url: str | None = None
    google_client_id: str | None = None


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ShareOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    document_id: UUID
    user: UserOut
    permission: Literal["editor", "viewer"]
    created_at: datetime


class ShareCreateRequest(BaseModel):
    email: str
    permission: Literal["editor", "viewer"] = "editor"

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        return _normalize_email(v)


class DocumentCreateRequest(BaseModel):
    title: str | None = Field(default="Untitled Document", max_length=255)
    content_html: str | None = ""

    @field_validator("title")
    @classmethod
    def normalize_title(cls, v: str | None) -> str:
        if v is None or not v.strip():
            return "Untitled Document"
        return v.strip()


class DocumentUpdateRequest(BaseModel):
    title: str | None = Field(default=None, max_length=255)
    content_html: str | None = None

    @field_validator("title")
    @classmethod
    def validate_non_empty_title(cls, v: str | None) -> str | None:
        if v is not None:
            stripped = v.strip()
            if not stripped:
                raise ValueError("Document title cannot be empty")
            return stripped
        return v


class DocumentSummary(BaseModel):
    id: UUID
    title: str
    owner: UserOut
    access_role: Literal["owner", "editor", "viewer"]
    source_filename: str | None = None
    share_count: int
    created_at: datetime
    updated_at: datetime


class DocumentListResponse(BaseModel):
    owned: list[DocumentSummary]
    shared: list[DocumentSummary]


class DocumentDetail(BaseModel):
    id: UUID
    title: str
    content_html: str
    owner: UserOut
    access_role: Literal["owner", "editor", "viewer"]
    source_filename: str | None = None
    shares: list[ShareOut]
    created_at: datetime
    updated_at: datetime


class HealthResponse(BaseModel):
    status: str
    database: str

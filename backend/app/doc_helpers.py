from typing import Literal
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.models import Document, DocumentShare, User
from app.schemas import DocumentDetail, DocumentSummary, ShareOut, UserOut

AccessRole = Literal["owner", "editor", "viewer"]


def get_document_or_404(db: Session, doc_id: UUID) -> Document:
    """Load a Document with owner and share relations or raise 404."""
    stmt = (
        select(Document)
        .options(
            joinedload(Document.owner),
            selectinload(Document.shares).joinedload(DocumentShare.user),
        )
        .where(Document.id == doc_id)
    )
    doc = db.scalar(stmt)
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found",
        )
    return doc


def get_user_access_role(doc: Document, user: User) -> AccessRole | None:
    """Return 'owner', 'editor', 'viewer', or None if the user has no access."""
    if doc.owner_id == user.id:
        return "owner"
    for share in doc.shares:
        if share.user_id == user.id:
            if share.permission in ("editor", "viewer"):
                return share.permission  # type: ignore[return-value]
    return None


def require_document_access(
    doc: Document,
    user: User,
    allowed_roles: tuple[AccessRole, ...] = ("owner", "editor", "viewer"),
) -> AccessRole:
    """Verify the user holds one of the allowed roles on the document, else raise 403."""
    role = get_user_access_role(doc, user)
    if role is None or role not in allowed_roles:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to perform this action on this document",
        )
    return role


def to_share_out(share: DocumentShare) -> ShareOut:
    return ShareOut(
        id=share.id,
        document_id=share.document_id,
        user=UserOut.model_validate(share.user),
        permission=share.permission,  # type: ignore[arg-type]
        created_at=share.created_at,
    )


def to_document_summary(doc: Document, access_role: AccessRole) -> DocumentSummary:
    return DocumentSummary(
        id=doc.id,
        title=doc.title,
        owner=UserOut.model_validate(doc.owner),
        access_role=access_role,
        source_filename=doc.source_filename,
        share_count=len(doc.shares),
        created_at=doc.created_at,
        updated_at=doc.updated_at,
    )


def to_document_detail(doc: Document, access_role: AccessRole) -> DocumentDetail:
    return DocumentDetail(
        id=doc.id,
        title=doc.title,
        content_html=doc.content_html,
        owner=UserOut.model_validate(doc.owner),
        access_role=access_role,
        source_filename=doc.source_filename,
        shares=[to_share_out(share) for share in doc.shares],
        created_at=doc.created_at,
        updated_at=doc.updated_at,
    )

from datetime import datetime, timezone
from pathlib import Path
from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.auth import get_current_user
from app.database import get_db
from app.doc_helpers import (
    get_document_or_404,
    require_document_access,
    to_document_detail,
    to_document_summary,
)
from app.file_parser import MAX_FILE_SIZE_BYTES, parse_uploaded_file, sanitize_html
from app.models import Document, DocumentShare, User
from app.realtime import get_document_member_ids, manager
from app.schemas import (
    DocumentCreateRequest,
    DocumentDetail,
    DocumentListResponse,
    DocumentSummary,
    DocumentUpdateRequest,
)

router = APIRouter(prefix="/api/documents", tags=["documents"])


@router.get("", response_model=DocumentListResponse)
def list_documents(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentListResponse:
    owned_docs = db.scalars(
        select(Document)
        .options(
            joinedload(Document.owner),
            selectinload(Document.shares).joinedload(DocumentShare.user),
        )
        .where(Document.owner_id == current_user.id)
        .order_by(Document.updated_at.desc(), Document.created_at.desc())
    ).all()

    shared_rows = db.scalars(
        select(DocumentShare)
        .options(
            joinedload(DocumentShare.document).joinedload(Document.owner),
            joinedload(DocumentShare.document)
            .selectinload(Document.shares)
            .joinedload(DocumentShare.user),
        )
        .join(Document, DocumentShare.document_id == Document.id)
        .where(
            DocumentShare.user_id == current_user.id,
            Document.owner_id != current_user.id,
        )
        .order_by(Document.updated_at.desc(), Document.created_at.desc())
    ).all()

    owned_summaries: list[DocumentSummary] = [
        to_document_summary(doc, "owner") for doc in owned_docs
    ]
    shared_summaries: list[DocumentSummary] = [
        to_document_summary(share.document, share.permission)  # type: ignore[arg-type]
        for share in shared_rows
    ]

    return DocumentListResponse(owned=owned_summaries, shared=shared_summaries)


@router.post("", response_model=DocumentDetail, status_code=status.HTTP_201_CREATED)
def create_document(
    payload: DocumentCreateRequest | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentDetail:
    body = payload or DocumentCreateRequest()
    doc = Document(
        title=body.title or "Untitled Document",
        content_html=sanitize_html(body.content_html),
        owner_id=current_user.id,
    )
    db.add(doc)
    db.commit()

    loaded = get_document_or_404(db, doc.id)
    manager.broadcast_from_sync(
        [str(current_user.id)],
        {"type": "workspace_changed", "document_id": str(loaded.id)},
    )
    return to_document_detail(loaded, "owner")


@router.post("/upload", response_model=DocumentDetail, status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile = File(...),
    title: str | None = Form(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentDetail:
    data = await file.read(MAX_FILE_SIZE_BYTES + 1)
    if len(data) > MAX_FILE_SIZE_BYTES:
        raise HTTPException(
            status_code=getattr(status, "HTTP_413_CONTENT_TOO_LARGE", 413),
            detail="File exceeds maximum allowed size of 5 MB",
        )

    default_title, sanitized_html = parse_uploaded_file(file.filename, data)
    resolved_title = title.strip()[:255] if title and title.strip() else default_title
    source_filename = Path(file.filename or "upload").name[:255] or None

    doc = Document(
        title=resolved_title,
        content_html=sanitized_html,
        owner_id=current_user.id,
        source_filename=source_filename,
    )
    db.add(doc)
    db.commit()

    loaded = get_document_or_404(db, doc.id)
    await manager.send_to_users(
        [str(current_user.id)],
        {"type": "workspace_changed", "document_id": str(loaded.id)},
    )
    return to_document_detail(loaded, "owner")


@router.get("/{doc_id}", response_model=DocumentDetail)
def get_document(
    doc_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentDetail:
    doc = get_document_or_404(db, doc_id)
    role = require_document_access(doc, current_user, ("owner", "editor", "viewer"))
    return to_document_detail(doc, role)


@router.patch("/{doc_id}", response_model=DocumentDetail)
def update_document(
    doc_id: UUID,
    payload: DocumentUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DocumentDetail:
    doc = get_document_or_404(db, doc_id)
    role = require_document_access(doc, current_user, ("owner", "editor"))

    if payload.title is not None:
        doc.title = payload.title
    if payload.content_html is not None:
        doc.content_html = sanitize_html(payload.content_html)
    doc.updated_at = datetime.now(timezone.utc)

    db.commit()
    loaded = get_document_or_404(db, doc.id)
    detail = to_document_detail(loaded, role)
    manager.broadcast_from_sync(
        get_document_member_ids(loaded),
        {
            "type": "doc_updated",
            "document_id": str(loaded.id),
            "title": loaded.title,
            "content_html": loaded.content_html,
            "updated_at": detail.updated_at.isoformat(),
            "editor_user_id": str(current_user.id),
            "editor_name": current_user.name,
        },
    )
    return detail


@router.delete("/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(
    doc_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    doc = get_document_or_404(db, doc_id)
    require_document_access(doc, current_user, ("owner",))
    member_ids = get_document_member_ids(doc)
    deleted_doc_id = str(doc.id)

    db.delete(doc)
    db.commit()
    manager.invalidate_doc_roles(deleted_doc_id)
    manager.broadcast_from_sync(
        member_ids,
        {"type": "doc_deleted", "document_id": deleted_doc_id},
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)

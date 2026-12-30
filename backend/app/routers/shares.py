from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.auth import get_current_user
from app.database import get_db
from app.doc_helpers import get_document_or_404, require_document_access, to_share_out
from app.models import DocumentShare, User
from app.realtime import get_document_member_ids, manager
from app.schemas import ShareCreateRequest, ShareOut

router = APIRouter(prefix="/api/documents/{doc_id}/shares", tags=["shares"])


@router.get("", response_model=list[ShareOut])
def list_shares(
    doc_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ShareOut]:
    doc = get_document_or_404(db, doc_id)
    require_document_access(doc, current_user, ("owner", "editor", "viewer"))
    return [to_share_out(share) for share in doc.shares]


@router.post("", response_model=ShareOut, status_code=status.HTTP_201_CREATED)
def upsert_share(
    doc_id: UUID,
    payload: ShareCreateRequest,
    response: Response,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> ShareOut:
    doc = get_document_or_404(db, doc_id)
    require_document_access(doc, current_user, ("owner",))

    if payload.email == current_user.email.lower():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot share a document with yourself",
        )

    target_user = db.scalar(select(User).where(func.lower(User.email) == payload.email))
    if target_user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No workspace user found with email '{payload.email}'",
        )

    existing_share = db.scalar(
        select(DocumentShare)
        .options(joinedload(DocumentShare.user))
        .where(
            DocumentShare.document_id == doc_id,
            DocumentShare.user_id == target_user.id,
        )
    )

    if existing_share is not None:
        existing_share.permission = payload.permission
        db.commit()
        db.refresh(existing_share)
        response.status_code = status.HTTP_200_OK
        loaded_doc = get_document_or_404(db, doc_id)
        manager.invalidate_doc_roles(str(doc_id))
        manager.broadcast_from_sync(
            get_document_member_ids(loaded_doc) | {str(target_user.id)},
            {"type": "shares_updated", "document_id": str(doc_id)},
        )
        return to_share_out(existing_share)

    share = DocumentShare(
        document_id=doc_id,
        user_id=target_user.id,
        permission=payload.permission,
    )
    db.add(share)
    db.commit()

    loaded_share = db.scalar(
        select(DocumentShare)
        .options(joinedload(DocumentShare.user))
        .where(DocumentShare.id == share.id)
    )
    assert loaded_share is not None
    loaded_doc = get_document_or_404(db, doc_id)
    manager.invalidate_doc_roles(str(doc_id))
    manager.broadcast_from_sync(
        get_document_member_ids(loaded_doc) | {str(target_user.id)},
        {"type": "shares_updated", "document_id": str(doc_id)},
    )
    return to_share_out(loaded_share)


@router.delete("/{share_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_share(
    doc_id: UUID,
    share_id: UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> Response:
    doc = get_document_or_404(db, doc_id)
    require_document_access(doc, current_user, ("owner",))

    share = db.scalar(
        select(DocumentShare).where(
            DocumentShare.id == share_id,
            DocumentShare.document_id == doc_id,
        )
    )
    if share is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Share entry not found",
        )

    member_ids = get_document_member_ids(doc) | {str(share.user_id)}
    db.delete(share)
    db.commit()
    manager.invalidate_doc_roles(str(doc_id))
    manager.broadcast_from_sync(
        member_ids,
        {"type": "shares_updated", "document_id": str(doc_id)},
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)

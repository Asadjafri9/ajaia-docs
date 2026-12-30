from uuid import UUID

from fastapi import APIRouter, WebSocket, WebSocketDisconnect, status
from sqlalchemy import select
from sqlalchemy.orm import selectinload

import app.database as app_database
from app.auth import verify_access_token
from app.doc_helpers import get_user_access_role
from app.file_parser import sanitize_html
from app.models import Document, User
from app.realtime import manager

router = APIRouter(tags=["realtime"])


def _serialize_user(user: User) -> dict[str, str]:
    return {
        "id": str(user.id),
        "email": user.email,
        "name": user.name,
        "avatar_color": user.avatar_color,
    }


def _check_doc_role(doc_id_str: str, user_id: UUID) -> str | None:
    try:
        doc_uuid = UUID(doc_id_str)
    except ValueError:
        return None

    db = app_database.SessionLocal()
    try:
        user = db.get(User, user_id)
        doc = db.scalar(
            select(Document)
            .options(selectinload(Document.shares))
            .where(Document.id == doc_uuid)
        )
        if user is None or doc is None:
            return None
        return get_user_access_role(doc, user)
    finally:
        db.close()


@router.websocket("/api/ws")
async def workspace_websocket(websocket: WebSocket, token: str | None = None) -> None:
    if not token:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    try:
        user_id = verify_access_token(token)
    except Exception:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    db = app_database.SessionLocal()
    try:
        user = db.get(User, user_id)
        if user is None:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return
        user_info = _serialize_user(user)
    finally:
        db.close()

    conn = await manager.connect(websocket, str(user_id), user_info)
    try:
        while True:
            data = await websocket.receive_json()
            if not isinstance(data, dict):
                continue

            msg_type = data.get("type")

            if msg_type == "ping":
                await websocket.send_json({"type": "pong"})
                continue

            if msg_type == "join_document":
                new_doc_id = data.get("document_id")
                old_doc_id = conn.active_doc_id

                if new_doc_id:
                    doc_key = str(new_doc_id)
                    role = _check_doc_role(doc_key, user_id)
                    if role is None:
                        continue
                    conn.active_doc_id = doc_key
                    if conn.doc_roles is not None:
                        conn.doc_roles[doc_key] = role
                else:
                    conn.active_doc_id = None

                if old_doc_id and old_doc_id != conn.active_doc_id:
                    await manager.broadcast_presence(old_doc_id)
                if conn.active_doc_id:
                    await manager.broadcast_presence(conn.active_doc_id)
                continue

            if msg_type == "typing":
                doc_id = data.get("document_id")
                if not doc_id or conn.active_doc_id != str(doc_id):
                    continue
                doc_key = str(doc_id)
                role = conn.doc_roles.get(doc_key) if conn.doc_roles else None
                if role is None:
                    role = _check_doc_role(doc_key, user_id)
                    if role and conn.doc_roles is not None:
                        conn.doc_roles[doc_key] = role
                if role not in ("owner", "editor"):
                    continue
                await manager.send_to_document(
                    doc_key,
                    {
                        "type": "typing",
                        "document_id": doc_key,
                        "user": user_info,
                        "is_typing": bool(data.get("is_typing", True)),
                        "sender_connection_id": conn.connection_id,
                    },
                    exclude_connection_id=conn.connection_id,
                )
                continue

            if msg_type == "live_edit":
                doc_id = data.get("document_id")
                if not doc_id:
                    continue
                doc_key = str(doc_id)
                role = conn.doc_roles.get(doc_key) if conn.doc_roles else None
                if role is None:
                    role = _check_doc_role(doc_key, user_id)
                    if role and conn.doc_roles is not None:
                        conn.doc_roles[doc_key] = role
                if role not in ("owner", "editor"):
                    continue

                payload: dict[str, object] = {
                    "type": "live_edit",
                    "document_id": str(doc_id),
                    "user": user_info,
                    "sender_connection_id": conn.connection_id,
                }
                if isinstance(data.get("title"), str):
                    payload["title"] = data["title"].strip()[:255]
                if isinstance(data.get("content_html"), str):
                    payload["content_html"] = sanitize_html(data["content_html"])

                await manager.send_to_document(
                    str(doc_id),
                    payload,
                    exclude_connection_id=conn.connection_id,
                )
    except WebSocketDisconnect:
        pass
    finally:
        removed = manager.disconnect(conn.connection_id)
        if removed and removed.active_doc_id:
            await manager.broadcast_presence(removed.active_doc_id)

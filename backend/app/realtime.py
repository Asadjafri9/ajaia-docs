import asyncio
from collections.abc import Iterable
from dataclasses import dataclass
from typing import Any
from uuid import uuid4

from fastapi import WebSocket

from app.models import Document


@dataclass
class ActiveConnection:
    connection_id: str
    websocket: WebSocket
    user_id: str
    user_info: dict[str, Any]
    active_doc_id: str | None = None
    doc_roles: dict[str, str] | None = None

    def __post_init__(self) -> None:
        if self.doc_roles is None:
            self.doc_roles = {}


def get_document_member_ids(doc: Document) -> set[str]:
    """Return all user IDs (owner + shared collaborators) who have access to doc."""
    ids = {str(doc.owner_id)}
    for share in doc.shares:
        ids.add(str(share.user_id))
    return ids


class ConnectionManager:
    """Manages active WebSocket connections for real-time presence, live edits, and workspace sync."""

    def __init__(self) -> None:
        self._connections: dict[str, ActiveConnection] = {}
        self._loop: asyncio.AbstractEventLoop | None = None

    def set_loop(self, loop: asyncio.AbstractEventLoop) -> None:
        self._loop = loop

    async def connect(
        self, websocket: WebSocket, user_id: str, user_info: dict[str, Any]
    ) -> ActiveConnection:
        await websocket.accept()
        conn = ActiveConnection(
            connection_id=str(uuid4()),
            websocket=websocket,
            user_id=user_id,
            user_info=user_info,
        )
        self._connections[conn.connection_id] = conn
        await self._safe_send(
            conn,
            {
                "type": "connected",
                "connection_id": conn.connection_id,
                "user": user_info,
            },
        )
        return conn

    def disconnect(self, connection_id: str) -> ActiveConnection | None:
        return self._connections.pop(connection_id, None)

    def invalidate_doc_roles(self, doc_id: str) -> None:
        """Clear cached per-connection role for doc_id after share or delete changes."""
        for conn in list(self._connections.values()):
            if conn.doc_roles is not None:
                conn.doc_roles.pop(doc_id, None)

    def get(self, connection_id: str) -> ActiveConnection | None:
        return self._connections.get(connection_id)

    def get_doc_presence(self, doc_id: str) -> list[dict[str, Any]]:
        """Return deduplicated active users currently viewing doc_id."""
        seen: dict[str, dict[str, Any]] = {}
        for conn in list(self._connections.values()):
            if conn.active_doc_id == doc_id and conn.user_id not in seen:
                seen[conn.user_id] = conn.user_info
        return list(seen.values())

    async def _safe_send(self, conn: ActiveConnection, payload: dict[str, Any]) -> bool:
        try:
            await conn.websocket.send_json(payload)
            return True
        except Exception:
            self._connections.pop(conn.connection_id, None)
            return False

    async def broadcast_presence(self, doc_id: str) -> None:
        active_users = self.get_doc_presence(doc_id)
        payload = {
            "type": "presence_update",
            "document_id": doc_id,
            "active_users": active_users,
        }
        targets = [
            conn
            for conn in list(self._connections.values())
            if conn.active_doc_id == doc_id
        ]
        for conn in targets:
            await self._safe_send(conn, payload)

    async def send_to_document(
        self,
        doc_id: str,
        payload: dict[str, Any],
        exclude_connection_id: str | None = None,
    ) -> None:
        targets = [
            conn
            for conn in list(self._connections.values())
            if conn.active_doc_id == doc_id
            and conn.connection_id != exclude_connection_id
        ]
        for conn in targets:
            await self._safe_send(conn, payload)

    async def send_to_users(
        self,
        user_ids: Iterable[str],
        payload: dict[str, Any],
        exclude_connection_id: str | None = None,
    ) -> None:
        target_ids = set(user_ids)
        if not target_ids or not self._connections:
            return
        targets = [
            conn
            for conn in list(self._connections.values())
            if conn.user_id in target_ids
            and conn.connection_id != exclude_connection_id
        ]
        for conn in targets:
            await self._safe_send(conn, payload)

    def broadcast_from_sync(
        self,
        user_ids: Iterable[str],
        payload: dict[str, Any],
        exclude_connection_id: str | None = None,
    ) -> None:
        """Schedule a user broadcast from synchronous FastAPI routes safely."""
        if not self._connections:
            return
        target_ids = list(user_ids)
        if not target_ids:
            return
        loop = self._loop
        if loop and loop.is_running():
            asyncio.run_coroutine_threadsafe(
                self.send_to_users(target_ids, payload, exclude_connection_id),
                loop,
            )


manager = ConnectionManager()

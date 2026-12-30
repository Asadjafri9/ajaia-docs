# Architecture & Engineering Decisions

## 1. System Architecture

```mermaid
flowchart LR
    U["User Browser"] -->|"HTTPS / Static SPA"| CF["Cloudflare Pages\nReact 19 + TypeScript + TipTap"]
    CF -->|"REST JSON + WS (/api/ws)"| R["Render Web Service\nFastAPI + SQLAlchemy 2.0 + Bleach"]
    R -->|"psycopg3 (TLS / Pooler)"| SB["Supabase\nPostgreSQL 17.12"]
```

### Layer Responsibilities
- **Frontend (`frontend/`):** React 19 + TypeScript + Vite 8 SPA using an editorial **Warm Paper, Charcoal Ink & Terracotta** design system (`Plus Jakarta Sans`, `Newsreader`, `Inter`, `JetBrains Mono`). Uses TipTap v3 (`StarterKit`, `Placeholder`, `CharacterCount`) for rich-text editing, an 80ms leading+trailing WebSocket throttle for live collaboration, 800ms debounced autosave (with flush on document/account/logout switch), client-side file validation (`.txt`/`.md`/`.docx`, non-empty, max 5 MB), and instant demo account switching.
- **Backend (`backend/`):** FastAPI application serving `/api/*` REST routes, `WS /api/ws` real-time WebSocket rooms, HMAC-SHA256 bearer token authentication, `.txt`/`.md`/`.docx` parsing + `bleach` HTML sanitization, and strict RBAC enforcement.
- **Database (Supabase PostgreSQL / SQLite fallback):** Stores `users`, `documents`, and `document_shares` with foreign-key cascading deletes and a uniqueness constraint on `(document_id, user_id)`. Defaults to local SQLite (`sqlite:///./ajaia_docs.db`) when `DATABASE_URL` is omitted and normalizes `postgres://` / `postgresql://` to `postgresql+psycopg://` with `prepare_threshold=None` for Supabase Pooler compatibility.

---

## 2. Data Model & RBAC Design

### Schema
- **`users`**: `id (UUID PK)`, `email (unique, indexed)`, `name`, `avatar_color`, `created_at`
- **`documents`**: `id (UUID PK)`, `title`, `content_html`, `owner_id (FK -> users.id CASCADE)`, `source_filename (nullable)`, `created_at`, `updated_at`
- **`document_shares`**: `id (UUID PK)`, `document_id (FK -> documents.id CASCADE)`, `user_id (FK -> users.id CASCADE)`, `permission ('editor' | 'viewer')`, `created_at`, `UNIQUE(document_id, user_id)`

### Access Control Matrix
Every `/api/documents*` REST endpoint and `WS /api/ws` action resolves the caller and evaluates access server-side:

| Action / Endpoint | Owner | Editor (`document_shares`) | Viewer (`document_shares`) | Unshared User |
|---|---|---|---|---|
| `GET /api/documents` | Appears in `owned` | Appears in `shared` | Appears in `shared` | Excluded |
| `GET /api/documents/{id}` | `200` | `200` | `200` | `403` |
| `PATCH /api/documents/{id}` | `200` | `200` | `403` | `403` |
| `DELETE /api/documents/{id}` | `204` | `403` | `403` | `403` |
| `GET /api/documents/{id}/shares` | `200` | `200` | `200` | `403` |
| `POST /api/documents/{id}/shares` | `200` / `201` (upsert) | `403` | `403` | `403` |
| `DELETE /api/documents/{id}/shares/{share_id}` | `204` | `403` | `403` | `403` |
| `WS live_edit` / `WS typing` | Broadcast | Broadcast | Ignored | Ignored |

---

## 3. Key Engineering Tradeoffs & Prioritization

1. **TipTap over raw `contentEditable` or custom AST editors:**
   - *Why:* TipTap provides deterministic ProseMirror schema behavior, clean HTML serialization, active-mark state for toolbar buttons, and built-in undo/redo without brittle browser `execCommand` quirks.
2. **Sanitized HTML persistence over custom JSON/CRDT document trees:**
   - *Why:* Storing HTML directly (`content_html`) allows lossless round-tripping between TipTap and imported `.docx`/`.md`/`.txt` files while avoiding a custom AST-to-DOCX/Markdown translation layer.
   - *Mitigation:* All uploaded, saved, and WebSocket-relayed HTML is passed through `bleach.clean` with an explicit tag allowlist (`p`, `br`, `h1`–`h3`, `strong`, `b`, `em`, `i`, `u`, `ul`, `ol`, `li`, `blockquote`, `code`, `pre`, `a`, `hr`) to prevent XSS.
3. **Lightweight WebSocket Presence & Draft Streaming (`WS /api/ws`) over full Yjs/CRDT infrastructure:**
   - *Why:* Once core persistence and RBAC were solid, we added a native FastAPI WebSocket `ConnectionManager` supporting live presence, typing indicators, sub-100ms draft streaming, and instant REST-triggered `doc_updated` / `shares_updated` / `doc_deleted` broadcasts—avoiding heavy Yjs server infrastructure while keeping single-node Render deployment simple.
   - *Key Optimization:* Per-connection `doc_roles` caching on `join_document` (invalidated automatically on share/delete changes) eliminated remote PostgreSQL round-trips per keystroke, reducing WebSocket relay latency from ~300–600ms per hop to `<1ms` on the server.
4. **Lightweight HMAC-SHA256 Token + Demo Switcher over full OAuth/password flows:**
   - *Why:* Reviewers need to test owner/editor/viewer boundaries across multiple users in seconds. Signed HMAC-SHA256 tokens using Python's stdlib (`hmac`, `hashlib`, `base64`) eliminate native crypto build dependencies on Render while still enforcing real cryptographic authentication on every API & WebSocket call.
5. **Synchronous SQLAlchemy 2.0 + `psycopg` with Supabase Pooler Support:**
   - *Why:* Straightforward to reason about and test cleanly across SQLite (unit tests) and Supabase PostgreSQL. Normalizing `postgres://` / `postgresql://` to `postgresql+psycopg://` and configuring `prepare_threshold=None` ensures compatibility with Supabase Pooler.

---

## 4. Current Scope vs. Next Steps

### Working in Current Release
- Full document lifecycle (create, list owned/shared, inline title rename, rich-text edit, autosave, delete)
- File upload & conversion for `.txt`, `.md`, and `.docx` (up to 5 MB) with validation and error handling
- Multi-user sharing (`editor` / `viewer`), permission updates (upsert), revocation, and quick account switching
- Real-time WebSocket presence, typing indicator, live draft streaming, and instant workspace sync
- Export to Markdown (`.md`), Print/PDF (`.pdf`), and Plain Text (`.txt`)

### Intentionally Deprioritized
- Character-level CRDT merge conflict resolution (Yjs/OT) for simultaneous same-line typing
- Revision history / diff snapshots
- Inline comments and @mentions
- Binary asset/image uploads embedded inside document bodies

### What We Would Build Next (With Another 2–4 Hours)
1. **CRDT / Yjs Merge + Multi-Worker Pub/Sub:** Back WebSocket rooms with Yjs (`y-py` / Hocuspocus) and Redis Pub/Sub for horizontal scaling across multiple Render instances.
2. **Document Version History:** Append periodic snapshots to a `document_versions` table so users can preview and restore prior states.
3. **Inline Comments & Activity Feed:** Add anchored comment threads and a sharing audit trail.

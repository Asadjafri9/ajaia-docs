# Ajaia Docs — Full Stack Product Engineer Assessment Specification

## 1. Product Overview
**Ajaia Docs** is a lightweight, collaborative document editor inspired by Google Docs, built for internal teams at Ajaia to create, format, import, and share documents seamlessly.

### Core Product Goals (Timebox: 4 Hours)
Prioritize depth, polish, and reliability across the core user journey rather than shallow feature sprawl:
1. **Document Creation & Rich-Text Editing** (TipTap-powered editor with autosave)
2. **File Upload into Workflow** (`.txt`, `.md`, `.docx` → new editable document)
3. **Sharing & Access Control** (Owned vs. Shared distinction, Editor vs. Viewer roles)
4. **Persistence** (Supabase PostgreSQL via SQLAlchemy)
5. **Engineering & Delivery Quality** (Validation, error handling, automated tests, live deployment on Cloudflare Pages + Render, clear architecture & AI workflow docs)

---

## 2. Tech Stack & Deployment Architecture

| Layer | Technology | Hosting / Platform |
|---|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS, TipTap, Lucide Icons | Cloudflare Pages |
| Backend | Python 3.11+, FastAPI, SQLAlchemy 2.0, Pydantic v2, `psycopg[binary]`, `python-docx`, `markdown` | Render (Web Service) |
| Database | PostgreSQL | Supabase |
| Testing | `pytest` + `httpx` (Backend), `vitest` + Testing Library (Frontend) | Local / CI |

### Repository Layout
```text
/
├── plan/
│   ├── requirements.md                  # This file (shared contract & spec)
│   ├── agent-1-backend.md               # Agent 1: FastAPI + Supabase Postgres + Pytest
│   ├── agent-2-frontend.md              # Agent 2: React + TS + TipTap + Vitest
│   └── agent-3-qa-docs-integration.md   # Agent 3: Docs, E2E verification, Deploy configs
├── backend/
│   ├── app/
│   │   ├── main.py                      # FastAPI entrypoint, CORS, lifespan seed
│   │   ├── config.py                    # Settings via env vars (DATABASE_URL, SECRET_KEY, CORS_ORIGINS)
│   │   ├── database.py                  # SQLAlchemy engine, SessionLocal, Base
│   │   ├── models.py                    # User, Document, DocumentShare ORM models
│   │   ├── schemas.py                   # Pydantic request/response schemas
│   │   ├── auth.py                      # Signed HMAC/JWT token + get_current_user dependency
│   │   ├── seed.py                      # Idempotent seed for 4 users + 3 sample docs
│   │   ├── file_parser.py               # .txt, .md, .docx -> sanitized HTML converter
│   │   └── routers/
│   │       ├── auth.py                  # /api/auth/*
│   │       ├── documents.py             # /api/documents/*
│   │       └── shares.py                # /api/documents/{id}/shares/*
│   ├── tests/
│   │   ├── conftest.py
│   │   └── test_api.py
│   ├── requirements.txt
│   ├── .env.example
│   └── render.yaml
├── frontend/
│   ├── public/
│   │   └── _redirects                   # Cloudflare Pages SPA fallback: /* /index.html 200
│   ├── src/
│   │   ├── api/client.ts                # Typed API client with auth header & error handling
│   │   ├── types/index.ts               # Shared TypeScript interfaces matching backend JSON
│   │   ├── context/AuthContext.tsx      # Current user, token, quick account switcher
│   │   ├── components/
│   │   │   ├── LoginModal.tsx           # Quick demo login & custom email login
│   │   │   ├── Sidebar.tsx              # "My Documents" vs "Shared with me", New, Upload
│   │   │   ├── EditorToolbar.tsx        # Bold, Italic, Underline, H1-H3, Lists, Quote, Undo/Redo
│   │   │   ├── DocumentEditor.tsx       # TipTap editor, inline title rename, autosave, export
│   │   │   ├── UploadModal.tsx          # Drag-and-drop .txt/.md/.docx uploader
│   │   │   └── ShareModal.tsx           # Manage shares (Editor/Viewer), revoke access
│   │   ├── tests/
│   │   │   └── App.test.tsx
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   └── index.css
│   ├── package.json
│   ├── tsconfig.json
│   ├── vite.config.ts
│   └── .env.example
├── README.md
├── ARCHITECTURE.md
├── AI_WORKFLOW.md
├── SUBMISSION.md
└── WALKTHROUGH_SCRIPT.md
```

---

## 3. Database Schema (Supabase PostgreSQL)

### `users`
- `id`: `UUID` (PK, default `uuid4`)
- `email`: `VARCHAR(255)` (UNIQUE, NOT NULL, indexed)
- `name`: `VARCHAR(120)` (NOT NULL)
- `avatar_color`: `VARCHAR(20)` (NOT NULL, e.g. `#2563EB`)
- `created_at`: `TIMESTAMP WITH TIME ZONE` (default `now()`)

### `documents`
- `id`: `UUID` (PK, default `uuid4`)
- `title`: `VARCHAR(255)` (NOT NULL, default `'Untitled Document'`)
- `content_html`: `TEXT` (NOT NULL, default `''`)
- `owner_id`: `UUID` (FK -> `users.id` ON DELETE CASCADE, NOT NULL, indexed)
- `source_filename`: `VARCHAR(255)` (NULLABLE — populated when created via file upload)
- `created_at`: `TIMESTAMP WITH TIME ZONE` (default `now()`)
- `updated_at`: `TIMESTAMP WITH TIME ZONE` (default `now()`, updated on save)

### `document_shares`
- `id`: `UUID` (PK, default `uuid4`)
- `document_id`: `UUID` (FK -> `documents.id` ON DELETE CASCADE, NOT NULL, indexed)
- `user_id`: `UUID` (FK -> `users.id` ON DELETE CASCADE, NOT NULL, indexed)
- `permission`: `VARCHAR(20)` (NOT NULL, `'editor'` or `'viewer'`, default `'editor'`)
- `created_at`: `TIMESTAMP WITH TIME ZONE` (default `now()`)
- **Constraint:** `UNIQUE(document_id, user_id)`

### Seeded Demo Accounts (Idempotent on Startup)
1. `alice@ajaia.io` — **Alice Chen** (`#2563EB`)
2. `bob@ajaia.io` — **Bob Martinez** (`#059669`)
3. `claire@ajaia.io` — **Claire Patel** (`#7C3AED`)
4. `david@ajaia.io` — **David Kim** (`#D97706`)

### Seeded Sample Documents (Only if `documents` table is empty)
1. **"Q3 Product Roadmap"** — Owned by Alice, shared with Bob (`editor`) and Claire (`viewer`). Rich HTML with H1, H2, bold, italic, bulleted list, numbered list.
2. **"Engineering Onboarding Checklist"** — Owned by Bob, shared with Alice (`viewer`).
3. **"Ajaia Launch Notes (Private Draft)"** — Owned by Alice, not shared.

---

## 4. Shared REST API Contract (Source of Truth)

**Conventions:**
- Base path: `/api`
- JSON keys: `snake_case` everywhere (strict 1:1 match between FastAPI Pydantic models and TypeScript interfaces).
- Auth header: `Authorization: Bearer <token>` (obtained from `POST /api/auth/login`).
- Error format: FastAPI standard `{ "detail": "Human-readable error message" }`.

### 4.1 Health & Auth
- `GET /api/health` → `200 { "status": "ok", "database": "connected" }`
- `GET /api/users` → `200 UserOut[]` (returns all workspace users so login switcher and share picker work cleanly; no auth required for demo login list)
- `POST /api/auth/login`
  - Request: `{ "email": "alice@ajaia.io", "name": "Optional Name if new" }`
  - Behavior: Finds user by email (case-insensitive) or creates a new user if not found. Returns signed token + user object.
  - Response `200`: `{ "access_token": "<token>", "token_type": "bearer", "user": UserOut }`
- `GET /api/auth/me` (Auth required) → `200 UserOut`

```json
// UserOut
{
  "id": "uuid",
  "email": "alice@ajaia.io",
  "name": "Alice Chen",
  "avatar_color": "#2563EB"
}
```

### 4.2 Documents
All `/api/documents` endpoints require `Authorization: Bearer <token>`.

- `GET /api/documents`
  - Returns documents grouped clearly into owned and shared:
  - Response `200`:
    ```json
    {
      "owned": [DocumentSummary],
      "shared": [DocumentSummary]
    }
    ```
  - `DocumentSummary`:
    ```json
    {
      "id": "uuid",
      "title": "Q3 Product Roadmap",
      "owner": UserOut,
      "access_role": "owner" | "editor" | "viewer",
      "source_filename": "notes.docx" | null,
      "share_count": 2,
      "created_at": "ISO-8601",
      "updated_at": "ISO-8601"
    }
    ```
- `POST /api/documents`
  - Request: `{ "title": "Untitled Document", "content_html": "" }` (both optional)
  - Response `201`: `DocumentDetail`
- `GET /api/documents/{doc_id}`
  - Access: Owner, Editor, or Viewer. Otherwise `403`. Not found -> `404`.
  - Response `200`: `DocumentDetail`:
    ```json
    {
      "id": "uuid",
      "title": "Q3 Product Roadmap",
      "content_html": "<h1>...</h1>",
      "owner": UserOut,
      "access_role": "owner" | "editor" | "viewer",
      "source_filename": null,
      "shares": [ShareOut],
      "created_at": "ISO-8601",
      "updated_at": "ISO-8601"
    }
    ```
- `PATCH /api/documents/{doc_id}`
  - Access: Owner or Editor only (`viewer` -> `403`).
  - Request: `{ "title"?: "New Title", "content_html"?: "<p>...</p>" }` (partial updates allowed; empty title rejected with `422` if blank whitespace).
  - Response `200`: `DocumentDetail`
- `DELETE /api/documents/{doc_id}`
  - Access: Owner only (`editor`/`viewer` -> `403`).
  - Response `204 No Content`

### 4.3 File Upload
- `POST /api/documents/upload` (Auth required, `multipart/form-data`)
  - Form field: `file` (required), optional `title` (string; defaults to filename without extension).
  - Supported extensions: `.txt`, `.md`, `.docx`. Max file size: `5 MB` (`5 * 1024 * 1024` bytes).
  - Validation errors: Unsupported extension -> `400`, file too large -> `413`, corrupted/unreadable `.docx` -> `400`.
  - Behavior: Parses file into clean HTML, persists as a new document owned by the current user with `source_filename = original_filename`.
  - Response `201`: `DocumentDetail`

### 4.4 Sharing
- `GET /api/documents/{doc_id}/shares` (Auth required; Owner, Editor, or Viewer can view who has access)
  - Response `200`: `ShareOut[]`
- `POST /api/documents/{doc_id}/shares` (Auth required; **Owner only**)
  - Request: `{ "email": "bob@ajaia.io", "permission": "editor" | "viewer" }`
  - Validation: Cannot share with yourself (`400`); user email must exist (`404` with helpful message). If already shared with that user, updates their permission (upsert).
  - Response `200` or `201`: `ShareOut`
- `DELETE /api/documents/{doc_id}/shares/{share_id}` (Auth required; **Owner only**)
  - Response `204 No Content`

```json
// ShareOut
{
  "id": "uuid",
  "document_id": "uuid",
  "user": UserOut,
  "permission": "editor" | "viewer",
  "created_at": "ISO-8601"
}
```

---

## 5. Intentional Scope Cuts & Tradeoffs (Document in ARCHITECTURE.md)
- **No CRDT/WebSocket simultaneous multi-cursor editing:** Prioritized rock-solid persistence, debounced autosave, and clear RBAC over operational transforms/Yjs complexity within a 4-hour timebox.
- **Lightweight Workspace Auth (Email + Signed Token + Quick Account Switcher):** Keeps reviewer evaluation effortless (zero email-verification friction) while still enforcing real server-side authorization on every API call.
- **HTML Storage with Sanitization:** TipTap outputs clean semantic HTML; storing sanitized HTML avoids custom AST serialization overhead while preserving formatting fidelity across refreshes and `.docx`/`.md` imports.

---

## 6. Inter-Agent Dependency & Communication Protocol
1. All 3 subagents read this `plan/requirements.md` as the **single source of truth** for API contracts, JSON field names, and folder ownership.
2. **Ownership boundaries (zero file conflicts):**
   - **Agent 1 (Backend):** Only writes inside `backend/`.
   - **Agent 2 (Frontend):** Only writes inside `frontend/`.
   - **Agent 3 (QA, Integration & Docs):** Writes root-level docs (`README.md`, `ARCHITECTURE.md`, `AI_WORKFLOW.md`, `SUBMISSION.md`, `WALKTHROUGH_SCRIPT.md`, `.gitignore`) and runs cross-stack verification.
3. **Automatic Dependency Resolution:**
   - If Agent 1 changes any endpoint or field name, it MUST immediately `send_message` Agent 2 and Agent 3.
   - If Agent 2 needs an extra field, CORS header, or endpoint behavior, it MUST `send_message` Agent 1 directly.
   - When Agent 1 and Agent 2 finish their builds and unit tests, they notify Agent 3 (and the coordinator) so Agent 3 can run end-to-end integration tests against the live backend + frontend and report any issues directly back to Agent 1 or Agent 2 to fix.

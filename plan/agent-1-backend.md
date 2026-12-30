# Implementation Plan — Agent 1: Backend & Supabase PostgreSQL (`backend/`)

## Scope & Ownership
You own everything inside `/Applications/Personal Projects/ajaia assessment /backend/`. Do not edit files in `frontend/` or root docs unless requested. Follow the API contract in `plan/requirements.md` strictly.

## Step-by-Step Tasks

### 1. Project Setup & Dependencies (`backend/requirements.txt`, `backend/.env.example`)
- Create a Python virtual environment (`backend/.venv`) using `python3 -m venv .venv`.
- Install and pin dependencies in `backend/requirements.txt`:
  - `fastapi>=0.115.0`
  - `uvicorn[standard]>=0.32.0`
  - `sqlalchemy>=2.0.36`
  - `psycopg[binary]>=3.2.0`
  - `pydantic>=2.9.0`
  - `pydantic-settings>=2.6.0`
  - `python-multipart>=0.0.12`
  - `python-docx>=1.1.2`
  - `markdown>=3.7`
  - `bleach>=6.2.0`
  - `pytest>=8.3.0`
  - `httpx>=0.27.0`
- Create `backend/.env.example` with:
  - `DATABASE_URL=postgresql+psycopg://postgres:<password>@<host>:5432/postgres`
  - `SECRET_KEY=change-me-in-production`
  - `CORS_ORIGINS=http://localhost:5173,http://127.0.0.1:5173`

### 2. Configuration & Database Layer (`app/config.py`, `app/database.py`, `app/models.py`)
- Normalize `DATABASE_URL` automatically: if it starts with `postgres://` or `postgresql://` (without `+psycopg`), convert it to `postgresql+psycopg://` so Render/Supabase URLs work out of the box.
- For Supabase Transaction Pooler compatibility, pass `connect_args={"prepare_threshold": None}` when using PostgreSQL (and omit for SQLite in tests).
- Define SQLAlchemy 2.0 models in `app/models.py`:
  - `User` (`id`, `email`, `name`, `avatar_color`, `created_at`)
  - `Document` (`id`, `title`, `content_html`, `owner_id`, `source_filename`, `created_at`, `updated_at`)
  - `DocumentShare` (`id`, `document_id`, `user_id`, `permission`, `created_at`, `UniqueConstraint("document_id", "user_id")`)
- Ensure `Base.metadata.create_all(bind=engine)` runs safely in FastAPI lifespan startup.

### 3. Auth & Seed (`app/auth.py`, `app/seed.py`)
- Implement lightweight signed token (HMAC-SHA256 base64 payload with `sub` user_id and `exp`) using Python stdlib (`hmac`, `hashlib`, `base64`, `json`) — zero extra crypto build issues on Render.
- `get_current_user` dependency parses `Authorization: Bearer <token>`, verifies signature, fetches `User` from DB, raises `401` if invalid.
- Idempotent seed in `app/seed.py`:
  - Upsert/ensure the 4 seeded users (`alice@ajaia.io`, `bob@ajaia.io`, `claire@ajaia.io`, `david@ajaia.io`).
  - If `documents` count is 0, create the 3 realistic sample documents + shares specified in `plan/requirements.md`.

### 4. File Upload Parser (`app/file_parser.py`)
- Support `.txt`, `.md`, `.docx` with strict 5 MB max size check.
- `.txt`: decode UTF-8 (fallback latin-1), escape HTML, split paragraphs into `<p>` tags.
- `.md`: render via `markdown.markdown(..., extensions=["extra", "sane_lists", "nl2br"])`.
- `.docx`: parse via `python-docx`:
  - Convert Heading 1/2/3 styles to `<h1>`, `<h2>`, `<h3>`.
  - Preserve inline runs: bold (`<strong>`), italic (`<em>`), underline (`<u>`).
  - Group consecutive list paragraphs (`List Bullet` / `List Number`) into `<ul><li>...</li></ul>` and `<ol><li>...</li></ol>`.
- Sanitize all resulting HTML with `bleach.clean` allowing safe rich-text tags (`p`, `br`, `h1`, `h2`, `h3`, `strong`, `b`, `em`, `i`, `u`, `ul`, `ol`, `li`, `blockquote`, `code`, `pre`, `a`, `hr`) so XSS is impossible.

### 5. Routers (`app/routers/auth.py`, `documents.py`, `shares.py`) & `app/main.py`
- Implement every endpoint in `plan/requirements.md` Section 4 with exact `snake_case` fields and status codes.
- Sanitize `content_html` on `POST /api/documents` and `PATCH /api/documents/{doc_id}` as well.
- Enforce strict authorization:
  - `GET /api/documents/{id}`: owner, editor, or viewer (`403` otherwise)
  - `PATCH /api/documents/{id}`: owner or editor (`403` for viewer/others)
  - `DELETE /api/documents/{id}`: owner only (`403` otherwise)
  - `POST/DELETE /api/documents/{id}/shares`: owner only (`403` otherwise)
- Configure CORS middleware using `CORS_ORIGINS` (comma-separated) + allow `Authorization` and `Content-Type` headers.

### 6. Automated Tests (`backend/tests/`)
- Write thorough `pytest` tests using FastAPI `TestClient` with an isolated SQLite test DB (`conftest.py`) AND verify startup/connection against Supabase PostgreSQL when `DATABASE_URL` is configured.
- Test cases required:
  1. Health check & seeded users exist.
  2. Auth login (seeded user + new user creation) and `/api/auth/me`.
  3. Document CRUD (create, list owned/shared, get, rename, edit rich HTML, delete).
  4. File upload: `.txt`, `.md`, `.docx` (dynamically generated via `python-docx` in test!) preserve formatting and create editable documents; unsupported `.exe`/`.pdf` returns `400`.
  5. Sharing & RBAC: owner shares with editor & viewer; editor can edit (`200`) but cannot delete (`403`) or manage shares (`403`); viewer can read (`200`) but cannot edit (`403`); unshared user gets `403`; revoking share removes access (`403`).

### 7. Render Deployment Config (`backend/render.yaml`)
- Add `backend/render.yaml` with `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, `rootDir: backend`, and documented env vars (`DATABASE_URL`, `SECRET_KEY`, `CORS_ORIGINS`).

## Communication & Handoff
- If you discover any needed change to the API contract, immediately message Agent 2 (Frontend) and Agent 3 (QA/Docs).
- When done and all pytest tests pass + Supabase connection is verified, message Agent 3 and the Coordinator with the test results and confirmation that the backend starts cleanly on `http://127.0.0.1:8000`.

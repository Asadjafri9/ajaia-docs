# Ajaia Docs

A lightweight, real-time collaborative rich-text document editor built for internal teams at Ajaia to create, format, import, share, and export documents seamlessly.

## Live Deployment & Repository

- **GitHub Repository:** `https://github.com/Asadjafri9/ajaia-docs`
- **Frontend (Cloudflare Pages):** `https://ajaia-docs-au6.pages.dev`
- **Backend API (Render):** `https://ajaia-docs-api-z59v.onrender.com`
- **Health Check:** `https://ajaia-docs-api-z59v.onrender.com/api/health`

---

## Core Capabilities & Stretch Enhancements

1. **Rich-Text Document Editing (TipTap):** Create, rename, edit, and delete documents with formatting support for headings (`H1`–`H3`), bold, italic, underline, inline code, bulleted/numbered lists, blockquotes, undo/redo, 800ms debounced autosave, and `.md` / `.pdf` / `.txt` export.
2. **File Upload into Editable Workflow:** Import `.txt`, `.md`, and `.docx` files (up to 5 MB) directly into sanitized, editable rich-text documents with `source_filename` tracking.
3. **Sharing & Role-Based Access Control (RBAC):** Clear separation between **My Documents** (owned) and **Shared with me**, with `owner`, `editor` (can read & edit), and `viewer` (read-only) permissions enforced on every REST and WebSocket action.
4. **Real-Time Collaboration (WebSockets):** Authenticated `WS /api/ws` channel delivering live presence indicators (online collaborator dots + hover tooltips), live typing indicators, sub-100ms live draft streaming, and instant share/delete workspace sync across connected sessions.
5. **Authentication (Demo Switcher + Email Sign Up/Sign In + Google OAuth):** 1-click demo login for quick review, salted `scrypt` email/password registration & sign-in (`/api/auth/signup`, `/api/auth/signin`), and Google OAuth via Supabase Auth (`/api/auth/google`).
6. **PostgreSQL Persistence:** SQLAlchemy 2.0 ORM backed by Supabase PostgreSQL (`PostgreSQL 17.12`), with idempotent demo seeding on startup and SQLite fallback for local isolated tests.

---

## Seeded Demo Accounts (30-Second Sharing Test)

Four demo accounts are seeded automatically on startup so you can test multi-user workflows immediately without registration friction:

| Name | Email | Role Hint | Pre-seeded Access |
|---|---|---|---|
| **Alice Chen** | `alice@ajaia.io` | Owner / Product Lead | Owns *Q3 Product Roadmap* & *Ajaia Launch Notes (Private Draft)*; Viewer on *Engineering Onboarding Checklist* |
| **Bob Martinez** | `bob@ajaia.io` | Editor / Engineering | Owns *Engineering Onboarding Checklist*; Editor on *Q3 Product Roadmap* |
| **Claire Patel** | `claire@ajaia.io` | Viewer / Design | Viewer on *Q3 Product Roadmap* |
| **David Kim** | `david@ajaia.io` | Clean / Operations | Clean workspace (test sharing/revocation from scratch) |

### Quick Walkthrough to Test Sharing & Real-Time Sync
1. Sign in as **Alice Chen** (`alice@ajaia.io`) from the landing page.
2. Open **Q3 Product Roadmap** (under *My Documents*) and click **Share** to view Bob (`editor`) and Claire (`viewer`), or share **Ajaia Launch Notes (Private Draft)** with David (`david@ajaia.io`).
3. Open an Incognito window (or use **Quick Switch Account** in the top bar) as **Bob Martinez** (`bob@ajaia.io`):
   - *Q3 Product Roadmap* appears under **Shared with me** with an `Editor` badge. With both windows open, online presence dots, `"Alice typing..."`, and live text updates stream in real time via WebSocket.
4. Switch to **Claire Patel** (`claire@ajaia.io`):
   - *Q3 Product Roadmap* appears with a `View only` badge; the formatting toolbar collapses into a calm lock banner (`View-only access — edits are disabled on this document`), and `PATCH /api/documents/{id}` returns `403`.

---

## Supported File Upload Formats

| Format | Max Size | Parsing Behavior |
|---|---|---|
| `.txt` | 5 MB | Decoded (UTF-8 with Latin-1 fallback), HTML-escaped, split into `<p>` paragraphs |
| `.md` | 5 MB | Converted via `markdown` (`extra`, `sane_lists`, `nl2br`) into semantic HTML |
| `.docx` | 5 MB | Parsed via `python-docx`: preserves `H1`–`H3`, **bold**, *italic*, underline, and bulleted/numbered lists |

All imported, edited, and WebSocket-streamed HTML is sanitized server-side with `bleach` to prevent XSS. Unsupported extensions (e.g. `.pdf`, `.exe`) return `400`, oversized files return `413`, and corrupted `.docx` files return `400`.

---

## Local Development Setup

### Prerequisites
- Python 3.11+
- Node.js 18+ and npm
- PostgreSQL (e.g., Supabase) or local SQLite for quick evaluation

### 1. Backend (FastAPI)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

cp .env.example .env
# Edit .env with your DATABASE_URL, SECRET_KEY, and CORS_ORIGINS
uvicorn app.main:app --reload --port 8000
```

The API will be available at `http://127.0.0.1:8000` (Swagger docs at `http://127.0.0.1:8000/docs`, WebSocket at `ws://127.0.0.1:8000/api/ws`).

### 2. Frontend (React + Vite)

```bash
cd frontend
npm install

cp .env.example .env
# Ensure VITE_API_URL=http://127.0.0.1:8000
npm run dev
```

Open `http://localhost:5173`.

---

## Running Automated Tests

### Backend (`pytest`)
```bash
cd backend
PYTHONPATH="" .venv/bin/pytest -v
```
*(Note: `PYTHONPATH=""` isolates `.venv` from any global system `pytest11` plugins.)*  
**Verified:** **9/9 tests passed** (`test_database_url_normalization`, `test_cors_origins_normalization`, `test_health_and_seeded_users_and_docs`, `test_auth_login_new_user_and_token_validation`, `test_auth_signup_signin_and_google_validation`, `test_document_crud_and_html_sanitization`, `test_file_uploads_txt_md_docx_and_validation`, `test_sharing_and_rbac_enforcement`, `test_websocket_realtime_presence_live_edit_and_share_events`).

### Frontend (`vitest` & production build)
```bash
cd frontend
npm run test -- --run
npm run build
```
**Verified:**
- `vitest`: **1 test file, 12/12 tests passed** (`Sidebar`, `UploadModal`, `ShareModal`, `App` integration smoke test, modal UX/autosave race protection, remote sync, WebSocket presence/typing/liveDraft, and Account Creation / Sign In / Google Auth).
- `npm run build` (`tsc -b && vite build`): **0 errors** (`dist/` built cleanly with `_redirects` and `favicon.svg`).

---

## Deployment Summary

1. **Database (Supabase):** Provision a PostgreSQL database and copy the Supavisor pooler URI (`postgres://` / `postgresql://` are normalized automatically to `postgresql+psycopg://` with `prepare_threshold=None`).
2. **Backend (Render):** Deploy using the root [render.yaml](file:///Applications/Personal%20Projects/ajaia%20assessment%20/render.yaml) Blueprint (`rootDir: backend`, `uvicorn app.main:app --host 0.0.0.0 --port $PORT`). Set `DATABASE_URL`, `SECRET_KEY`, and `CORS_ORIGINS` (including your Cloudflare Pages domain).
3. **Frontend (Cloudflare Pages):** Build `frontend/` (`npm run build`, output `dist/`) with `VITE_API_URL` pointing to your Render service (or deploy directly via `npx wrangler pages deploy dist`). [frontend/public/_redirects](file:///Applications/Personal%20Projects/ajaia%20assessment%20/frontend/public/_redirects) handles SPA routing (`/* /index.html 200`).

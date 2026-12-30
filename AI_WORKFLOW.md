# AI Workflow & Engineering Reflection

This project was built using an **AI-native multi-agent engineering workflow** inside the Antigravity agentic IDE, structured to mirror a tightly coordinated product engineering team where AI accelerated execution while human judgment governed scope, UX quality, and verification.

## 1. Tools & Orchestration Setup

- **Planning & Contract Design:** Authored [plan/requirements.md](file:///Applications/Personal%20Projects/ajaia%20assessment%20/plan/requirements.md) first as the single source of truth for database schema, REST endpoints, `snake_case` JSON payloads, HTTP status codes, and intentional scope cuts.
- **Parallel Subagent Execution (`backend/`, `frontend/`, `root`):** Split implementation across three specialized agents with strict directory ownership:
  1. **Backend Agent (`backend/`):** FastAPI routers, SQLAlchemy 2.0 models, HMAC-SHA256 auth, `.txt`/`.md`/`.docx` parser, `bleach` HTML sanitization, WebSocket `ConnectionManager`, and `pytest` suite.
  2. **Frontend Agent (`frontend/`):** React 19 + TypeScript + Vite + Tailwind CSS + TipTap editor, typed API/WebSocket clients, `AuthContext` with quick account switching, modals (`UploadModal`, `ShareModal`, `LoginModal`), and Vitest tests.
  3. **QA, Integration & Docs Agent:** Git hygiene, documentation, cross-stack schema auditing, automated test runs, and live HTTP E2E verification.
- **Independent Senior Audit Pass:** Ran an independent reviewer pass over the full codebase after parallel build completion to surface subtle state, autosave, CORS, and deployment bugs before moving forward.

---

## 2. Where AI Materially Sped Up Delivery

1. **Contract-First Parallelism:** Defining `plan/requirements.md` upfront enabled backend and frontend agents to build simultaneously without blocking each other on API shapes.
2. **Boilerplate & Parser Scaffolding:** Generating SQLAlchemy models, Pydantic schemas, TipTap toolbar wiring, and the `python-docx` list/heading/inline-run HTML converter took minutes instead of hours.
3. **Rapid Test Generation:** Quickly produced `pytest` RBAC + WebSocket matrices and `python-docx` in-memory fixtures alongside Vitest + Testing Library UI assertions.
4. **Targeted Performance Debugging:** Diagnosing why WebSocket live updates initially took ~2–3 seconds across tabs (remote Supabase DB queries inside the `live_edit` handler + 200ms reset debounce) and fixing it down to sub-1ms server relay + 80ms throttle.

---

## 3. What AI-Generated Output Was Changed, Rejected, or Fixed

Real bugs and design issues caught during human review, live testing, and the Senior Audit pass:
- **Rejected Generic AI-Generated SaaS Styling:** The first frontend pass used generic blue/indigo gradients, rainbow icon boxes, and bright neon avatar circles. Replaced the entire UI with a cohesive **Warm Paper (`#F7F5F0`), Charcoal Ink (`#1A1918`) & Terracotta (`#C45335`)** editorial system (`Plus Jakarta Sans`, `Newsreader`, `JetBrains Mono`), fixed crushed collaborator avatars, rebalanced demo account cards, and removed duplicate view-only banners.
- **Eliminated Per-Keystroke DB Round-Trips in `WS /api/ws`:** Initial WebSocket code queried remote Supabase PostgreSQL on every `live_edit` and `typing` frame, causing 2–3s lag. Replaced with per-connection `doc_roles` caching on `join_document` (invalidated automatically on share/delete changes) and an 80ms leading+trailing client throttle, verified at `[7.92, 0.4, 0.3, 0.3, 0.27] ms` server relay latency.
- **Stale `isViewer` Closure & Spurious `onUpdate` (`App.tsx`, `DocumentEditor.tsx`):** Keyed `<DocumentEditor key={activeDoc.id} />`, tracked `isViewerRef`/`performSaveRef`, and added `lastSyncedHtmlRef` so ProseMirror's initial mount DOM normalization never triggers false `"Unsaved changes"` or blocks remote sync.
- **In-Flight Autosave Race Condition (`DocumentEditor.tsx`):** Fixed `performSave` so `pendingHtmlRef.current` is cleared only when `pendingHtmlRef.current === payload.content_html`, preserving edits typed while a `PATCH` is in flight.
- **Flushing Pending Saves on Sign Out & Upload (`App.tsx`):** Added `await editorRef.current?.flushPendingSave()` before logout and upload doc replacement.
- **Root `render.yaml` Blueprint & Trailing-Slash CORS (`render.yaml`, `backend/app/config.py`):** Moved `render.yaml` from `backend/` to repo root (`rootDir: backend`) for Render Blueprint auto-detection and normalized trailing slashes in `CORS_ORIGINS`.
- **Unused Dependency Cleanup:** Removed unused `@tiptap/extension-underline` (`StarterKit` v3 includes Underline natively).

---

## 4. Verification Results

1. **Backend Automated Tests (`PYTHONPATH="" .venv/bin/pytest -v`):** **9/9 passed** (URL & CORS normalization, health/seeding, HMAC auth & case-insensitive login, email/password signup & signin + Google token validation, CRUD + XSS sanitization, `.txt`/`.md`/`.docx` uploads + error handling, RBAC matrix, and WebSocket presence + `shares_updated` + sanitized `live_edit`).
2. **Frontend Tests & Production Build (`npm run test -- --run && npm run build`):**
   - `vitest`: **1 test file, 12/12 tests passed** (`Sidebar`, `UploadModal`, `ShareModal`, `App` smoke test, modal UX/autosave race protection, remote sync, WebSocket presence/typing/liveDraft, and Account Creation / Sign In / Google Auth).
   - `tsc -b && vite build`: **0 TypeScript or bundle errors**.
   - **Color Audit:** `grep` confirmed zero leftover cool `blue-*`/`slate-*`/`emerald-*` Tailwind classes in `frontend/src/`.
3. **Live Supabase PostgreSQL & WebSocket Verification:** Verified live table creation, seeding, `.docx` upload, sharing, Bob edit, delete, and sub-1ms WebSocket relay against Supabase `PostgreSQL 17.12`.

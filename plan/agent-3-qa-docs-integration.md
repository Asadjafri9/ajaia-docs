# Implementation Plan — Agent 3: Integration, QA & Assessment Documentation

## Scope & Ownership
You own root-level project documentation, git hygiene, and end-to-end integration verification:
- `.gitignore`
- `README.md`
- `ARCHITECTURE.md`
- `AI_WORKFLOW.md`
- `SUBMISSION.md`
- `WALKTHROUGH_SCRIPT.md`

Do NOT edit code inside `backend/` or `frontend/` directly unless coordinated — instead, if you find any bug, contract mismatch, or UX issue during integration testing, message Agent 1 (`backend`) or Agent 2 (`frontend`) directly via `send_message` with exact repro steps so they fix it cleanly.

## Step-by-Step Tasks

### 1. Root Hygiene & Documentation Drafts (Run Immediately in Parallel)
- Create root `.gitignore` (ignoring `.venv`, `__pycache__`, `node_modules`, `dist`, `.env`, `.DS_Store`, `*.db`, `*.sqlite3`).
- Draft comprehensive, concise, reviewer-friendly deliverables matching every rubric requirement:
  1. **`README.md`:**
     - Project overview & live URLs section (with placeholders ready to fill after deployment).
     - Seeded demo accounts table (`alice@ajaia.io`, `bob@ajaia.io`, `claire@ajaia.io`, `david@ajaia.io`) and how to test sharing in 30 seconds.
     - Supported file upload types (`.txt`, `.md`, `.docx`, max 5 MB) and how each is parsed.
     - Local setup & run instructions (Backend + Supabase PostgreSQL + Frontend).
     - How to run automated tests (`pytest` and `npm run test`).
     - Deployment guide summary (Supabase DB + Render Backend + Cloudflare Pages Frontend).
  2. **`ARCHITECTURE.md`:**
     - System architecture diagram (Mermaid or ASCII): Cloudflare Pages (React/TipTap) → Render (FastAPI) → Supabase (PostgreSQL).
     - Data model & RBAC design (`owner`, `editor`, `viewer`).
     - Key engineering tradeoffs & prioritization (why TipTap, why FastAPI + SQLAlchemy sync/psycopg with Supabase, why HTML sanitization, why no CRDTs in a 4-hour timebox).
     - What is working, what was intentionally deprioritized, and what we would build next with another 2–4 hours (real-time presence/Yjs, version history, inline comments, attachments).
  3. **`AI_WORKFLOW.md`:**
     - Honest, concrete AI-native workflow note:
       - Tools used (Antigravity agentic IDE with multi-agent parallel orchestration: Neon for planning/review, Hydrogen subagents for parallel backend/frontend/QA execution).
       - Where AI materially sped up work (scaffolding FastAPI + TipTap, writing `.docx` parser, parallelizing frontend/backend against a shared API contract, generating test cases).
       - What AI-generated output was reviewed, changed, or rejected (will be updated with real observations from our verification phase — e.g., Supabase pooler `prepare_threshold`, HTML sanitization, strict RBAC edge cases).
       - How correctness, UX quality, and reliability were verified (pytest RBAC & file upload tests, Vitest UI tests, live end-to-end API + browser verification).
  4. **`SUBMISSION.md`:**
     - Clean checklist of all deliverables in the Google Drive folder, live deployment URL placeholder, walkthrough video URL placeholder, seeded test accounts, and honest status summary.
  5. **`WALKTHROUGH_SCRIPT.md`:**
     - A tight 3–5 minute walkthrough video script covering: main user flow, end-to-end working features, intentional scope cuts, key architecture decisions, and AI workflow.

### 2. End-to-End Integration & QA Verification (Once Agent 1 & Agent 2 Report Ready)
- Start the backend (`uvicorn app.main:app --port 8000`) and run live HTTP checks against all endpoints (including against Supabase PostgreSQL if `.env` is configured):
  - `GET /api/health`
  - `GET /api/users`
  - `POST /api/auth/login` as Alice and Bob
  - `GET /api/documents` (verify owned vs shared split)
  - `POST /api/documents` + `PATCH` + `GET` (verify persistence)
  - `POST /api/documents/upload` with `.txt`, `.md`, `.docx`, and invalid `.pdf`
  - `POST /api/documents/{id}/shares` + verify Bob's access as editor & viewer
- Verify frontend builds cleanly (`npm run build`) and frontend tests pass (`npm run test`), and backend tests pass (`pytest`).
- Check that every field name in `frontend/src/types/index.ts` and `frontend/src/api/client.ts` matches `backend/app/schemas.py` 100%.
- If ANY mismatch or bug is found, immediately message Agent 1 or Agent 2 with the exact file, line, and fix needed, then re-verify once they fix it.
- Update `AI_WORKFLOW.md` and `README.md` with actual verified test counts and any real fixes made during QA.

## Handoff
- Report final verification results (backend tests, frontend tests, frontend build, live API E2E checks, doc completeness) to the Coordinator.

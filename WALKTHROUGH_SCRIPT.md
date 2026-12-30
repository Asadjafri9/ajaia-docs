# Ajaia Docs — Walkthrough Video Script (3–5 Minutes)

**Target Duration:** ~4 minutes  
**Goal:** Demonstrate the core end-to-end user journey, real-time collaboration, persistence, RBAC, architecture tradeoffs, and AI-native workflow.

---

### 0:00 – 0:30 | Landing Page & Product Framing
- **On Screen:** Open the Ajaia Docs editorial landing page.
- **Talking Points:**
  - *"Hi, this is Ajaia Docs — a lightweight collaborative document editor built within the assessment timebox."*
  - *"We prioritized depth and craft across four core pillars—rich-text editing with autosave, file import into editable docs, role-based sharing, and Supabase PostgreSQL persistence—plus real-time WebSocket presence and `.md`/`.pdf`/`.txt` export."*
  - Click **Alice Chen (`alice@ajaia.io`)** to enter the workspace immediately.

### 0:30 – 1:30 | Main User Flow: Create, Format, Autosave & Persistence
- **On Screen:** Sidebar showing **My Documents** vs **Shared with me**.
- **Talking Points:**
  - Point out the clear separation between owned documents and shared documents.
  - Click **New Document**, rename it inline (e.g., *"Architecture Review Notes"*), and format content using the TipTap toolbar: Heading 1, bold/italic/underline, inline code, bulleted list, and blockquote.
  - Point out the debounced autosave indicator (`Saving...` → `Saved`).
  - **Hard-refresh the browser (`Cmd+R`)** to prove the title and formatted HTML persist in Supabase PostgreSQL.

### 1:30 – 2:15 | File Upload into Workflow (`.txt`, `.md`, `.docx`)
- **On Screen:** Click **Import** to open the Upload Modal.
- **Talking Points:**
  - Highlight the explicit supported formats (`.txt`, `.md`, `.docx` up to 5 MB) and show client validation on an unsupported `.pdf` file, then import a `.docx` or `.md` file.
  - Show how headings, bold/italic text, and lists convert cleanly into an editable document, and export it via **Export → Markdown / PDF / Plain Text**.

### 2:15 – 3:15 | Sharing, RBAC & Real-Time WebSockets
- **On Screen:** Open *Q3 Product Roadmap* in two side-by-side windows (Alice in normal window, Bob or Claire in Incognito).
- **Talking Points:**
  - Show **online presence dots** in the header avatar stack, type in Alice's window to show **`Alice typing...`** and instant live draft sync in Bob's window without refreshing.
  - Share a private doc with Bob as `Editor` and watch it appear immediately in Bob's **Shared with me** sidebar; switch to **Claire (`claire@ajaia.io`)** to show `View only` enforcement (`View-only access — edits are disabled on this document`).

### 3:15 – 4:15 | Architecture, Intentional Scope Cuts & AI Workflow
- **On Screen:** Show `ARCHITECTURE.md` / `AI_WORKFLOW.md` briefly.
- **Talking Points:**
  - **Stack:** React 19 + TypeScript + TipTap on Cloudflare Pages → FastAPI + SQLAlchemy 2.0 + Bleach + WebSockets on Render → Supabase PostgreSQL.
  - **Key Tradeoffs:** Chose sanitized HTML storage + lightweight WebSocket room presence/draft streaming over heavy Yjs/CRDT infrastructure; cached per-connection roles in `WS /api/ws` to drop relay latency from ~2–3s down to `<1ms` on the server; used signed HMAC tokens + quick account switcher for frictionless review.
  - **AI Workflow:** Used a contract-first multi-agent workflow (`plan/requirements.md`), rejected initial generic AI styling for a deliberate Warm Paper & Terracotta design system, caught and fixed an autosave race condition + stale `isViewer` closure, and verified with `8/8` pytest + `11/11` vitest tests.

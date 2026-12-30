# Submission Checklist — Ajaia Docs

**Candidate:** Syed Muhammad Asad Jafri (`s.asadjafri9@gmail.com`)  
**Role:** Full Stack Product Engineer (AI-Native)

---

## 1. Live Links & Repository
- **Live Product (Cloudflare Pages):** https://ajaia-docs-au6.pages.dev
- **Live Backend API & WebSockets (Render):** https://ajaia-docs-api-z59v.onrender.com
- **API Health Check:** https://ajaia-docs-api-z59v.onrender.com/api/health
- **GitHub Repository:** https://github.com/Asadjafri9/ajaia-docs
- **Walkthrough Video URL:** `<TBD — add 3–5 min unlisted Loom/YouTube link>`

---

## 2. Deliverable Checklist

| Deliverable | Status | Details |
|---|---|---|
| Rich-text document creation, editing & autosave (`TipTap`) | Verified | TipTap v3, headings (`H1`–`H3`), inline marks, lists, blockquotes, inline code, 800ms autosave + flush |
| File upload into workflow (`.txt`, `.md`, `.docx`, max 5 MB) | Verified | Preserves structure & inline formatting; client + server validation; `bleach` XSS sanitization |
| Authentication (Sign Up, Sign In, Google OAuth, Demo Accounts) | Verified | Salted `scrypt` email/password auth, Supabase Google OAuth, 4 seeded demo accounts + 1-click switcher |
| Sharing & RBAC (`owner`, `editor`, `viewer`) + revocation | Verified | Clear **My Documents** vs **Shared with me** split; server-enforced `403` boundaries |
| Real-time collaboration (`WS /api/ws`) | Verified | Sub-1ms backend relay, online collaborator presence dots, live typing indicator & instant sync |
| Document Exports (`.md`, Print/PDF `.pdf`, `.txt`) | Verified | Clean client-side export menu in document header |
| Supabase PostgreSQL persistence (SQLAlchemy 2.0) | Verified | Live Supabase `PostgreSQL 17.12` (`us-east-1`) + SQLite fallback for isolated tests |
| Automated test suites (`pytest` + `vitest`) + production build | Verified | Backend `pytest`: **9/9 passed**; Frontend `vitest`: **12/12 passed**; `npm run build`: **0 errors** |
| [README.md](file:///Applications/Personal%20Projects/ajaia%20assessment%20/README.md) | Complete | Setup, demo accounts, supported upload formats, test commands & deploy guide |
| [ARCHITECTURE.md](file:///Applications/Personal%20Projects/ajaia%20assessment%20/ARCHITECTURE.md) | Complete | System diagram, RBAC matrix, key tradeoffs, WebSocket latency optimization & next steps |
| [AI_WORKFLOW.md](file:///Applications/Personal%20Projects/ajaia%20assessment%20/AI_WORKFLOW.md) | Complete | Multi-agent workflow, rejected/fixed AI outputs & verification results |
| [WALKTHROUGH_SCRIPT.md](file:///Applications/Personal%20Projects/ajaia%20assessment%20/WALKTHROUGH_SCRIPT.md) | Complete | 3–5 minute demo script |
| [WALKTHROUGH_URL.txt](file:///Applications/Personal%20Projects/ajaia%20assessment%20/WALKTHROUGH_URL.txt) | Placeholder | Ready for unlisted Loom/YouTube URL |

---

## 3. Seeded Test Accounts (30-Second Sharing Review)

| User | Email | Role & Pre-Seeded Access |
|---|---|---|
| **Alice Chen** | `alice@ajaia.io` | Owner of *Q3 Product Roadmap* & *Ajaia Launch Notes (Private Draft)*; Viewer on *Engineering Onboarding Checklist* |
| **Bob Martinez** | `bob@ajaia.io` | Editor on *Q3 Product Roadmap*; Owner of *Engineering Onboarding Checklist* |
| **Claire Patel** | `claire@ajaia.io` | View-only on *Q3 Product Roadmap* (demonstrates read-only UI & server `403` enforcement) |
| **David Kim** | `david@ajaia.io` | Clean workspace for testing fresh share grants, upgrades/downgrades, and revocation |

*(Reviewers can also register a brand-new account via **Create account** or sign in with **Continue with Google**.)*

---

## 4. Honest Status Summary
- **What Is Working End-to-End:** Full document lifecycle, rich-text editing & persistence on Supabase PostgreSQL, `.txt`/`.md`/`.docx` upload conversion, `.md`/`.pdf`/`.txt` export, multi-user RBAC sharing, real-time WebSocket presence/typing/live edits, Email Sign Up/Sign In, Google OAuth, 9/9 backend tests, 12/12 frontend tests, and live Cloudflare Pages + Render deployment.
- **What Was Intentionally Deprioritized:** Full character-level CRDT merge conflict resolution (Yjs/OT) for simultaneous same-line typing, version history snapshots, inline comment threads, and embedded binary image uploads.
- **What I Would Build Next (With Another 2–4 Hours):** Yjs/CRDT state merging backed by Redis Pub/Sub for horizontal multi-worker scaling, a `document_versions` snapshot history drawer with diff restore, and anchored inline comment threads.

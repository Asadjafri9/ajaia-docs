# Submission Checklist — Ajaia Docs

## 1. Links & Artifacts
- **GitHub Repository:** `https://github.com/Asadjafri9/ajaia-docs`
- **Live Frontend URL (Cloudflare Pages):** `https://ajaia-docs-au6.pages.dev`
- **Live Backend URL (Render):** `https://ajaia-docs-api-z59v.onrender.com`
- **Walkthrough Video URL:** `<TBD — add 3–5 min video link>`
- **Source Code:** Full repository containing `backend/`, `frontend/`, `plan/`, `render.yaml`, and documentation deliverables.

---

## 2. Deliverable Checklist

| Deliverable | Status | Notes |
|---|---|---|
| Rich-text document creation, editing & autosave (`TipTap`) | Verified | TipTap v3 + 800ms debounced autosave + flush on switch; persistence verified on Supabase PostgreSQL |
| File upload into workflow (`.txt`, `.md`, `.docx`, max 5 MB) | Verified | Preserves headings, bold/italic/underline, lists; rejects `.pdf`/corrupt `.docx` (`400`) |
| Sharing & RBAC (`owner`, `editor`, `viewer`) + revocation | Verified | Enforced server-side (`403` on unauthorized edit/delete/share) & live HTTP tested |
| Real-time collaboration (`WS /api/ws`, presence, typing, live edits) | Verified | Sub-1ms backend relay, 80ms client throttle, online dots & instant workspace sync |
| Exports (`.md`, Print/PDF `.pdf`, `.txt`) | Verified | Available in editor header Export menu |
| Supabase PostgreSQL persistence (SQLAlchemy 2.0) | Verified | Live Supabase `PostgreSQL 17.12` + SQLite fallback for isolated tests |
| Automated test suites (`pytest` + `vitest`) + production build | Verified | Backend `pytest`: **8/8 passed**; Frontend `vitest`: **11/11 passed**; `npm run build`: **0 errors** |
| [README.md](file:///Applications/Personal%20Projects/ajaia%20assessment%20/README.md) | Complete | Setup, demo accounts, verified test commands, deploy guide |
| [ARCHITECTURE.md](file:///Applications/Personal%20Projects/ajaia%20assessment%20/ARCHITECTURE.md) | Complete | System diagram, RBAC table, tradeoffs, WebSocket optimization & next steps |
| [AI_WORKFLOW.md](file:///Applications/Personal%20Projects/ajaia%20assessment%20/AI_WORKFLOW.md) | Complete | Multi-agent workflow, rejected/fixed AI outputs & verification results |
| [WALKTHROUGH_SCRIPT.md](file:///Applications/Personal%20Projects/ajaia%20assessment%20/WALKTHROUGH_SCRIPT.md) | Complete | 3–5 minute demo script |
| [WALKTHROUGH_URL.txt](file:///Applications/Personal%20Projects/ajaia%20assessment%20/WALKTHROUGH_URL.txt) | Placeholder | Ready to paste unlisted Loom/YouTube URL |
| Deployment configs ([render.yaml](file:///Applications/Personal%20Projects/ajaia%20assessment%20/render.yaml), [frontend/public/_redirects](file:///Applications/Personal%20Projects/ajaia%20assessment%20/frontend/public/_redirects)) | Verified | Root Render Blueprint (`rootDir: backend`) + Cloudflare Pages SPA fallback |

---

## 3. Seeded Test Accounts

| User | Email | Recommended Testing Focus |
|---|---|---|
| **Alice Chen** | `alice@ajaia.io` | Owns *Q3 Product Roadmap* & *Ajaia Launch Notes (Private Draft)*; share manager |
| **Bob Martinez** | `bob@ajaia.io` | `Editor` on *Q3 Product Roadmap*; owns *Engineering Onboarding Checklist* |
| **Claire Patel** | `claire@ajaia.io` | `Viewer` (read-only) on *Q3 Product Roadmap* |
| **David Kim** | `david@ajaia.io` | Clean account for testing fresh share grants and revocation |

---

## 4. Honest Status Summary
- **Working:** Full document CRUD, rich-text formatting, `.txt`/`.md`/`.docx` import, `.md`/`.pdf`/`.txt` export, RBAC sharing, real-time WebSocket presence/typing/live edits, Supabase PostgreSQL persistence, 8/8 backend tests, 11/11 frontend tests, and production Vite build.
- **Pending Final Steps:** Recording/attaching the 3–5 min walkthrough video link (`WALKTHROUGH_URL.txt`) and uploading the Google Drive submission folder.

# Implementation Plan — Agent 2: Frontend & Rich-Text Editor (`frontend/`)

## Scope & Ownership
You own everything inside `/Applications/Personal Projects/ajaia assessment /frontend/`. Do not edit files in `backend/` or root docs unless requested. Follow the API contract in `plan/requirements.md` strictly.

## Step-by-Step Tasks

### 1. Project Scaffolding (`frontend/`)
- Scaffold a Vite + React + TypeScript project in `frontend/`.
- Install dependencies:
  - `@tiptap/react`, `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/extension-underline`, `@tiptap/extension-placeholder`, `@tiptap/extension-character-count`
  - `lucide-react`
  - Tailwind CSS (`tailwindcss`, `@tailwindcss/vite` or `postcss`/`autoprefixer` — whichever is cleanest with Vite)
  - Testing: `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `jsdom`
- Create `frontend/.env.example` with `VITE_API_URL=http://127.0.0.1:8000`.
- Create `frontend/public/_redirects` containing `/* /index.html 200` for Cloudflare Pages SPA routing.

### 2. Typed API Client & Auth Context (`src/types/index.ts`, `src/api/client.ts`, `src/context/AuthContext.tsx`)
- Define TypeScript interfaces matching `plan/requirements.md` (`User`, `DocumentSummary`, `DocumentDetail`, `ShareItem`, `DocumentListResponse`, `LoginResponse`).
- Implement `api/client.ts` using `import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000'`:
  - Automatically attaches `Authorization: Bearer <token>` from `localStorage`.
  - Parses FastAPI `{ detail }` error responses into clean `Error` messages.
  - Handles `204 No Content` cleanly.
- Implement `AuthContext.tsx`:
  - Loads workspace users (`GET /api/users`).
  - Persists token in `localStorage` and validates with `GET /api/auth/me` on mount.
  - Supports instant account switching (`switchUser(email)`) so reviewers can jump between Alice, Bob, Claire, and David in one click to test sharing!

### 3. Clean, Modern Google-Docs-Inspired UI Design
Aim for crisp, calm, high-craft product UI (white/slate surfaces, subtle borders, blue primary accent `#2563EB`, clean typography, responsive layout):
- **Login Screen (`LoginModal.tsx` / full-page welcome when logged out):**
  - Clean Ajaia Docs branding.
  - One-click Demo Account cards (Alice Chen, Bob Martinez, Claire Patel, David Kim) showing their roles.
  - Custom email + name sign-in form for creating a new workspace user.
- **Top Header / Navigation:**
  - App logo ("Ajaia Docs") + sidebar toggle on mobile.
  - Active user pill with **Quick Switch Account** dropdown (shows all seeded accounts + Sign Out) — makes demonstrating sharing effortless.
- **Sidebar (`Sidebar.tsx`):**
  - Primary CTA buttons: **New Document** and **Import File** (`.txt`, `.md`, `.docx`).
  - Search/filter input for documents.
  - Two clearly separated sections with counts:
    1. **My Documents** (owned docs — shows share count badge if shared, delete icon on hover with confirmation).
    2. **Shared with me** (shared docs — shows owner's avatar/name + role pill: `Editor` or `View only`).
- **Document Editor Workspace (`DocumentEditor.tsx` + `EditorToolbar.tsx`):**
  - Document header:
    - Inline editable document title (disabled for `viewer`; saves on blur or Enter).
    - Source file badge if imported (e.g., `Imported from spec.docx`).
    - Save status indicator (`Saving...`, `Saved`, `Unsaved changes`, or error retry).
    - Explicit **Save** button (for `owner`/`editor`).
    - **Export** dropdown: Export as Markdown (`.md`) or Print / Save as PDF (`window.print()`).
    - **Share** button (shows collaborator avatars/count; opens `ShareModal`; only Owner can modify shares, others can view collaborators).
  - Read-only banner when `access_role === 'viewer'`: `"You have view-only access to this document."`
  - **Rich-Text Formatting Toolbar (`EditorToolbar.tsx`):**
    - Normal text, Heading 1, Heading 2, Heading 3
    - Bold, Italic, Underline
    - Bulleted list, Numbered list, Blockquote
    - Undo, Redo
    - Active state highlighting for current cursor selection.
  - **Document Paper Canvas:**
    - Centered white page (`max-w-3xl mx-auto`) with generous padding, clean prose typography for `h1/h2/h3/p/ul/ol/blockquote`.
    - Debounced autosave (1.2 seconds after last edit) + immediate save when switching documents or clicking Save.
    - Subtle footer showing word count, character count, and last updated timestamp.
- **File Upload Modal (`UploadModal.tsx`):**
  - Drag-and-drop zone + file picker.
  - **Explicitly states supported file types:** `.txt`, `.md`, `.docx` (max 5 MB).
  - Client-side validation for extension and size before upload, plus clear server error display.
  - Optional custom title override.
  - On success: closes modal, refreshes document list, and opens the newly created editable document immediately.
- **Share Modal (`ShareModal.tsx`):**
  - Add collaborator: dropdown/picker of workspace users (excluding self) OR email input + role selector (`Can edit` / `Can view`) + Share button.
  - List of current collaborators with avatar, name, email, role badge/toggle, and Remove button (for Owner).
  - Clear feedback toasts/messages on success or error.

### 4. Automated Frontend Tests (`frontend/src/tests/App.test.tsx`)
- Write Vitest + React Testing Library tests covering:
  1. Sidebar clearly separates "My Documents" and "Shared with me" and shows role badges.
  2. UploadModal displays supported file types (`.txt`, `.md`, `.docx`) and rejects unsupported file types (e.g., `.pdf`) with a clear validation message.
  3. ShareModal allows owner to share and displays existing collaborators.
- Verify `npm run test` and `npm run build` both succeed with zero TypeScript or bundle errors.

## Communication & Handoff
- If you encounter any ambiguity or need an API adjustment, message Agent 1 (Backend) directly.
- When `npm run test` and `npm run build` pass, notify Agent 3 (QA/Docs) and the Coordinator.

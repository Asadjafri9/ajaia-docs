from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Document, DocumentShare, User

SEED_USERS = [
    {"email": "alice@ajaia.io", "name": "Alice Chen", "avatar_color": "#2563EB"},
    {"email": "bob@ajaia.io", "name": "Bob Martinez", "avatar_color": "#059669"},
    {"email": "claire@ajaia.io", "name": "Claire Patel", "avatar_color": "#7C3AED"},
    {"email": "david@ajaia.io", "name": "David Kim", "avatar_color": "#D97706"},
]

ROADMAP_HTML = """<h1>Q3 Product Roadmap — Ajaia Platform</h1>
<p>This living document aligns product, engineering, and design on our core milestones for <strong>Q3</strong>. Please add inline notes or update status as sprints close.</p>
<h2>Strategic Priorities</h2>
<ul>
  <li><strong>Collaborative Document Workflows:</strong> Ship rich-text editing, <em>.docx/.md/.txt</em> import, and role-based sharing across teams.</li>
  <li><strong>Enterprise Reliability:</strong> Maintain 99.95% API uptime with automated health checks and zero-downtime migrations.</li>
  <li><strong>Latency Reduction:</strong> Keep document load and autosave round-trips under 150ms p95.</li>
</ul>
<h2>Execution Timeline</h2>
<ol>
  <li><strong>Weeks 1–4:</strong> Core workspace editor, autosave pipeline, and Supabase persistence.</li>
  <li><strong>Weeks 5–8:</strong> Document import pipeline, granular editor/viewer permissions, and audit logging.</li>
  <li><strong>Weeks 9–12:</strong> Export polish, customer beta rollout, and performance tuning.</li>
</ol>
<blockquote><p>Focus on depth and reliability across the core workflow before expanding surface area.</p></blockquote>"""

ONBOARDING_HTML = """<h1>Engineering Onboarding Checklist</h1>
<p>Welcome to Ajaia Engineering! Complete these steps during your first week to get your local environment running smoothly.</p>
<h2>Day 1 Setup</h2>
<ol>
  <li>Clone the monorepo and verify <strong>Python 3.11+</strong> and <strong>Node.js 20+</strong> are installed.</li>
  <li>Review the REST API contract and database schema in the architecture docs.</li>
  <li>Run the automated backend and frontend test suites locally.</li>
</ol>
<h2>Team Norms</h2>
<ul>
  <li>Keep pull requests focused with clear test coverage.</li>
  <li>Use <em>Editor</em> access for active collaborators and <em>Viewer</em> access for stakeholder review.</li>
</ul>"""

PRIVATE_DRAFT_HTML = """<h1>Ajaia Launch Notes (Private Draft)</h1>
<p>Working scratchpad for the upcoming product announcement and customer demo script.</p>
<h2>Key Talking Points</h2>
<ul>
  <li>Zero-friction document creation and instant autosave.</li>
  <li>Seamless import from existing <strong>.docx</strong>, <strong>.md</strong>, and <strong>.txt</strong> files.</li>
  <li>Clear separation between <em>My Documents</em> and <em>Shared with me</em>.</li>
</ul>"""


def seed_database(db: Session) -> None:
    """Idempotently seed the 4 demo users and 3 sample documents if none exist."""
    users_by_email: dict[str, User] = {}

    for spec in SEED_USERS:
        existing = db.scalar(select(User).where(User.email == spec["email"]))
        if existing is None:
            existing = User(**spec)
            db.add(existing)
        users_by_email[spec["email"]] = existing

    db.flush()

    doc_count = db.query(Document).count()
    if doc_count == 0:
        alice = users_by_email["alice@ajaia.io"]
        bob = users_by_email["bob@ajaia.io"]
        claire = users_by_email["claire@ajaia.io"]

        roadmap = Document(
            title="Q3 Product Roadmap",
            content_html=ROADMAP_HTML,
            owner_id=alice.id,
        )
        onboarding = Document(
            title="Engineering Onboarding Checklist",
            content_html=ONBOARDING_HTML,
            owner_id=bob.id,
        )
        private_draft = Document(
            title="Ajaia Launch Notes (Private Draft)",
            content_html=PRIVATE_DRAFT_HTML,
            owner_id=alice.id,
        )

        db.add_all([roadmap, onboarding, private_draft])
        db.flush()

        db.add_all(
            [
                DocumentShare(document_id=roadmap.id, user_id=bob.id, permission="editor"),
                DocumentShare(document_id=roadmap.id, user_id=claire.id, permission="viewer"),
                DocumentShare(document_id=onboarding.id, user_id=alice.id, permission="viewer"),
            ]
        )

    db.commit()

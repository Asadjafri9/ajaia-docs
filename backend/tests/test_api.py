import io
import uuid

from docx import Document as DocxDocument
from fastapi.testclient import TestClient

from app.config import Settings, normalize_database_url
from app.file_parser import MAX_FILE_SIZE_BYTES


def login_as(client: TestClient, email: str, name: str | None = None) -> tuple[str, dict]:
    payload: dict[str, str] = {"email": email}
    if name is not None:
        payload["name"] = name
    res = client.post("/api/auth/login", json=payload)
    assert res.status_code == 200, res.text
    body = res.json()
    return body["access_token"], body["user"]


def auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_database_url_normalization() -> None:
    assert normalize_database_url(None) == "sqlite:///./ajaia_docs.db"
    assert normalize_database_url("") == "sqlite:///./ajaia_docs.db"
    assert (
        normalize_database_url("postgres://user:pass@host:5432/db")
        == "postgresql+psycopg://user:pass@host:5432/db"
    )
    assert (
        normalize_database_url("postgresql://user:pass@host:5432/db")
        == "postgresql+psycopg://user:pass@host:5432/db"
    )
    assert (
        normalize_database_url("postgresql+psycopg://user:pass@host:6543/db")
        == "postgresql+psycopg://user:pass@host:6543/db"
    )


def test_cors_origins_normalization() -> None:
    cfg = Settings(CORS_ORIGINS="https://ajaia-docs.pages.dev/, http://localhost:5173/")
    assert cfg.cors_origins_list == [
        "https://ajaia-docs.pages.dev",
        "http://localhost:5173",
    ]

    wildcard_cfg = Settings(CORS_ORIGINS="*")
    assert wildcard_cfg.cors_origins_list == ["*"]


def test_health_and_seeded_users_and_docs(client: TestClient) -> None:
    health = client.get("/api/health")
    assert health.status_code == 200
    assert health.json() == {"status": "ok", "database": "connected"}

    users_res = client.get("/api/users")
    assert users_res.status_code == 200
    users = users_res.json()
    emails = {u["email"] for u in users}
    assert emails == {
        "alice@ajaia.io",
        "bob@ajaia.io",
        "claire@ajaia.io",
        "david@ajaia.io",
    }

    alice_token, _ = login_as(client, "alice@ajaia.io")
    alice_docs = client.get("/api/documents", headers=auth_headers(alice_token)).json()
    assert len(alice_docs["owned"]) == 2
    assert len(alice_docs["shared"]) == 1
    assert alice_docs["shared"][0]["access_role"] == "viewer"

    bob_token, _ = login_as(client, "bob@ajaia.io")
    bob_docs = client.get("/api/documents", headers=auth_headers(bob_token)).json()
    assert len(bob_docs["owned"]) == 1
    assert len(bob_docs["shared"]) == 1
    assert bob_docs["shared"][0]["access_role"] == "editor"


def test_auth_login_new_user_and_token_validation(client: TestClient) -> None:
    # Unauthenticated request fails with 401
    assert client.get("/api/auth/me").status_code == 401
    assert client.get("/api/documents").status_code == 401

    # Tampered token fails with 401
    assert (
        client.get("/api/auth/me", headers=auth_headers("invalid.token")).status_code == 401
    )

    # Case-insensitive login for existing user
    token, user = login_as(client, "ALICE@AJAIA.IO")
    assert user["email"] == "alice@ajaia.io"
    me_res = client.get("/api/auth/me", headers=auth_headers(token))
    assert me_res.status_code == 200
    assert me_res.json()["id"] == user["id"]

    # New user creation on login
    new_token, new_user = login_as(client, "elena@ajaia.io", name="Elena Rostova")
    assert new_user["email"] == "elena@ajaia.io"
    assert new_user["name"] == "Elena Rostova"
    me_new = client.get("/api/auth/me", headers=auth_headers(new_token))
    assert me_new.status_code == 200
    assert me_new.json()["email"] == "elena@ajaia.io"


def test_auth_signup_signin_and_google_validation(client: TestClient) -> None:
    # Providers endpoint responds cleanly
    prov = client.get("/api/auth/providers")
    assert prov.status_code == 200
    assert "google_enabled" in prov.json()

    # Sign up a new user with email, name, and password
    signup_res = client.post(
        "/api/auth/signup",
        json={
            "email": "Sam.Founder@ajaia.io",
            "name": "Sam Founder",
            "password": "secure-password-123",
        },
    )
    assert signup_res.status_code == 201, signup_res.text
    signup_data = signup_res.json()
    assert signup_data["user"]["email"] == "sam.founder@ajaia.io"
    assert signup_data["user"]["auth_provider"] == "email"

    # Duplicate email signup rejected (409)
    dup_res = client.post(
        "/api/auth/signup",
        json={
            "email": "sam.founder@ajaia.io",
            "name": "Sam Duplicate",
            "password": "another-password",
        },
    )
    assert dup_res.status_code == 409

    # Passwordless demo /login blocked for password-protected account (401)
    bypass_res = client.post("/api/auth/login", json={"email": "sam.founder@ajaia.io"})
    assert bypass_res.status_code == 401

    # Wrong password rejected (401)
    bad_signin = client.post(
        "/api/auth/signin",
        json={"email": "sam.founder@ajaia.io", "password": "wrong-password"},
    )
    assert bad_signin.status_code == 401

    # Valid sign-in succeeds (200) and token works on /api/auth/me
    good_signin = client.post(
        "/api/auth/signin",
        json={"email": "sam.founder@ajaia.io", "password": "secure-password-123"},
    )
    assert good_signin.status_code == 200
    tok = good_signin.json()["access_token"]
    assert client.get("/api/auth/me", headers=auth_headers(tok)).status_code == 200

    # Google endpoint rejects missing token cleanly (400)
    google_bad = client.post("/api/auth/google", json={})
    assert google_bad.status_code == 400


def test_document_crud_and_html_sanitization(client: TestClient) -> None:
    token, _ = login_as(client, "david@ajaia.io")
    headers = auth_headers(token)

    # Create
    create_res = client.post(
        "/api/documents",
        headers=headers,
        json={
            "title": "Architecture Spec",
            "content_html": '<h1>Overview</h1><script>alert("xss")</script><p onclick="evil()">Hello</p>',
        },
    )
    assert create_res.status_code == 201, create_res.text
    doc = create_res.json()
    doc_id = doc["id"]
    assert doc["title"] == "Architecture Spec"
    assert doc["access_role"] == "owner"
    assert "<script" not in doc["content_html"]
    assert "onclick" not in doc["content_html"]
    assert "<h1>Overview</h1>" in doc["content_html"]

    # List
    list_res = client.get("/api/documents", headers=headers)
    assert list_res.status_code == 200
    assert [d["id"] for d in list_res.json()["owned"]] == [doc_id]

    # Get
    get_res = client.get(f"/api/documents/{doc_id}", headers=headers)
    assert get_res.status_code == 200
    assert get_res.json()["title"] == "Architecture Spec"

    # Reject blank whitespace title with 422
    bad_patch = client.patch(
        f"/api/documents/{doc_id}",
        headers=headers,
        json={"title": "   "},
    )
    assert bad_patch.status_code == 422

    # Valid patch
    patch_res = client.patch(
        f"/api/documents/{doc_id}",
        headers=headers,
        json={"title": "Architecture Spec v2", "content_html": "<p>Updated body</p>"},
    )
    assert patch_res.status_code == 200
    assert patch_res.json()["title"] == "Architecture Spec v2"
    assert patch_res.json()["content_html"] == "<p>Updated body</p>"

    # Delete
    del_res = client.delete(f"/api/documents/{doc_id}", headers=headers)
    assert del_res.status_code == 204
    assert client.get(f"/api/documents/{doc_id}", headers=headers).status_code == 404
    assert client.get(f"/api/documents/{uuid.uuid4()}", headers=headers).status_code == 404


def test_file_uploads_txt_md_docx_and_validation(client: TestClient) -> None:
    token, _ = login_as(client, "david@ajaia.io")
    headers = auth_headers(token)

    # 1. .txt upload
    txt_res = client.post(
        "/api/documents/upload",
        headers=headers,
        files={"file": ("meeting-notes.txt", b"Line one\nLine two\n\nSecond paragraph", "text/plain")},
    )
    assert txt_res.status_code == 201, txt_res.text
    txt_doc = txt_res.json()
    assert txt_doc["title"] == "meeting-notes"
    assert txt_doc["source_filename"] == "meeting-notes.txt"
    assert "<p>Line one<br>Line two</p>" in txt_doc["content_html"] or "<p>Line one<br />Line two</p>" in txt_doc["content_html"]
    assert "<p>Second paragraph</p>" in txt_doc["content_html"]

    # 2. .md upload with custom title & XSS payload stripped
    md_content = b"# Sprint Plan\n\n- **Backend** ready\n- *Frontend* ready\n\n<script>bad()</script>"
    md_res = client.post(
        "/api/documents/upload",
        headers=headers,
        data={"title": "Custom Sprint Title"},
        files={"file": ("sprint.md", md_content, "text/markdown")},
    )
    assert md_res.status_code == 201, md_res.text
    md_doc = md_res.json()
    assert md_doc["title"] == "Custom Sprint Title"
    assert md_doc["source_filename"] == "sprint.md"
    assert "<h1>Sprint Plan</h1>" in md_doc["content_html"]
    assert "<strong>Backend</strong>" in md_doc["content_html"]
    assert "<em>Frontend</em>" in md_doc["content_html"]
    assert "<script" not in md_doc["content_html"]

    # 3. .docx upload generated dynamically with python-docx
    docx_obj = DocxDocument()
    docx_obj.add_heading("Quarterly Review", level=1)
    docx_obj.add_heading("Highlights", level=2)
    p = docx_obj.add_paragraph()
    r_bold = p.add_run("Bold ")
    r_bold.bold = True
    r_italic = p.add_run("Italic ")
    r_italic.italic = True
    r_under = p.add_run("Underlined")
    r_under.underline = True

    docx_obj.add_paragraph("Bullet Item A", style="List Bullet")
    docx_obj.add_paragraph("Bullet Item B", style="List Bullet")
    docx_obj.add_paragraph("Number Item 1", style="List Number")
    docx_obj.add_paragraph("Number Item 2", style="List Number")

    buf = io.BytesIO()
    docx_obj.save(buf)
    buf.seek(0)

    docx_res = client.post(
        "/api/documents/upload",
        headers=headers,
        files={
            "file": (
                "quarterly.docx",
                buf.read(),
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    )
    assert docx_res.status_code == 201, docx_res.text
    docx_doc = docx_res.json()
    assert docx_doc["title"] == "quarterly"
    assert docx_doc["source_filename"] == "quarterly.docx"
    html = docx_doc["content_html"]
    assert "<h1>Quarterly Review</h1>" in html
    assert "<h2>Highlights</h2>" in html
    assert "<strong>Bold </strong>" in html
    assert "<em>Italic </em>" in html
    assert "<u>Underlined</u>" in html
    assert "<ul>" in html and "<li>Bullet Item A</li>" in html and "<li>Bullet Item B</li>" in html
    assert "<ol>" in html and "<li>Number Item 1</li>" in html and "<li>Number Item 2</li>" in html

    # 4. Unsupported extension (.pdf, .exe) -> 400
    bad_ext = client.post(
        "/api/documents/upload",
        headers=headers,
        files={"file": ("report.pdf", b"%PDF-1.4", "application/pdf")},
    )
    assert bad_ext.status_code == 400

    bad_exe = client.post(
        "/api/documents/upload",
        headers=headers,
        files={"file": ("malware.exe", b"MZ", "application/octet-stream")},
    )
    assert bad_exe.status_code == 400

    # 5. Corrupted .docx -> 400
    bad_docx = client.post(
        "/api/documents/upload",
        headers=headers,
        files={"file": ("broken.docx", b"not-a-valid-zip", "application/octet-stream")},
    )
    assert bad_docx.status_code == 400

    # 6. Oversized file (> 5 MB) -> 413
    oversized = client.post(
        "/api/documents/upload",
        headers=headers,
        files={"file": ("huge.txt", b"a" * (MAX_FILE_SIZE_BYTES + 1), "text/plain")},
    )
    assert oversized.status_code == 413


def test_sharing_and_rbac_enforcement(client: TestClient) -> None:
    alice_token, _ = login_as(client, "alice@ajaia.io")
    bob_token, _ = login_as(client, "bob@ajaia.io")
    claire_token, _ = login_as(client, "claire@ajaia.io")
    david_token, _ = login_as(client, "david@ajaia.io")

    # Alice creates a fresh private document
    doc = client.post(
        "/api/documents",
        headers=auth_headers(alice_token),
        json={"title": "RBAC Test Doc", "content_html": "<p>Initial</p>"},
    ).json()
    doc_id = doc["id"]

    # Self-share rejected (400) and unknown user rejected (404)
    assert (
        client.post(
            f"/api/documents/{doc_id}/shares",
            headers=auth_headers(alice_token),
            json={"email": "alice@ajaia.io", "permission": "editor"},
        ).status_code
        == 400
    )
    assert (
        client.post(
            f"/api/documents/{doc_id}/shares",
            headers=auth_headers(alice_token),
            json={"email": "nobody@ajaia.io", "permission": "editor"},
        ).status_code
        == 404
    )

    # Share with Bob as editor (201) and Claire as viewer (201)
    bob_share_res = client.post(
        f"/api/documents/{doc_id}/shares",
        headers=auth_headers(alice_token),
        json={"email": "bob@ajaia.io", "permission": "editor"},
    )
    assert bob_share_res.status_code == 201
    bob_share_id = bob_share_res.json()["id"]

    claire_share_res = client.post(
        f"/api/documents/{doc_id}/shares",
        headers=auth_headers(alice_token),
        json={"email": "claire@ajaia.io", "permission": "viewer"},
    )
    assert claire_share_res.status_code == 201
    claire_share_id = claire_share_res.json()["id"]

    # Editor (Bob) can read, view shares, and edit, but CANNOT delete or manage shares
    assert client.get(f"/api/documents/{doc_id}", headers=auth_headers(bob_token)).status_code == 200
    assert (
        client.get(f"/api/documents/{doc_id}/shares", headers=auth_headers(bob_token)).status_code
        == 200
    )
    bob_edit = client.patch(
        f"/api/documents/{doc_id}",
        headers=auth_headers(bob_token),
        json={"content_html": "<p>Edited by Bob</p>"},
    )
    assert bob_edit.status_code == 200
    assert bob_edit.json()["access_role"] == "editor"

    assert (
        client.delete(f"/api/documents/{doc_id}", headers=auth_headers(bob_token)).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/documents/{doc_id}/shares",
            headers=auth_headers(bob_token),
            json={"email": "david@ajaia.io", "permission": "viewer"},
        ).status_code
        == 403
    )
    assert (
        client.delete(
            f"/api/documents/{doc_id}/shares/{claire_share_id}",
            headers=auth_headers(bob_token),
        ).status_code
        == 403
    )

    # Viewer (Claire) can read and list shares, but CANNOT edit, delete, or manage shares
    claire_get = client.get(f"/api/documents/{doc_id}", headers=auth_headers(claire_token))
    assert claire_get.status_code == 200
    assert claire_get.json()["access_role"] == "viewer"
    assert (
        client.get(
            f"/api/documents/{doc_id}/shares", headers=auth_headers(claire_token)
        ).status_code
        == 200
    )
    assert (
        client.patch(
            f"/api/documents/{doc_id}",
            headers=auth_headers(claire_token),
            json={"content_html": "<p>Hack</p>"},
        ).status_code
        == 403
    )
    assert (
        client.delete(f"/api/documents/{doc_id}", headers=auth_headers(claire_token)).status_code
        == 403
    )

    # Unshared user (David) gets 403 on everything
    assert client.get(f"/api/documents/{doc_id}", headers=auth_headers(david_token)).status_code == 403
    assert (
        client.patch(
            f"/api/documents/{doc_id}",
            headers=auth_headers(david_token),
            json={"title": "Nope"},
        ).status_code
        == 403
    )
    assert (
        client.delete(f"/api/documents/{doc_id}", headers=auth_headers(david_token)).status_code
        == 403
    )
    assert (
        client.get(
            f"/api/documents/{doc_id}/shares", headers=auth_headers(david_token)
        ).status_code
        == 403
    )

    # Owner upserts Bob from editor -> viewer (200), Bob can no longer edit
    downgrade = client.post(
        f"/api/documents/{doc_id}/shares",
        headers=auth_headers(alice_token),
        json={"email": "bob@ajaia.io", "permission": "viewer"},
    )
    assert downgrade.status_code == 200
    assert downgrade.json()["permission"] == "viewer"
    assert (
        client.patch(
            f"/api/documents/{doc_id}",
            headers=auth_headers(bob_token),
            json={"title": "Blocked"},
        ).status_code
        == 403
    )

    # Owner revokes Bob's share -> Bob loses read access (403)
    revoke = client.delete(
        f"/api/documents/{doc_id}/shares/{bob_share_id}",
        headers=auth_headers(alice_token),
    )
    assert revoke.status_code == 204
    assert client.get(f"/api/documents/{doc_id}", headers=auth_headers(bob_token)).status_code == 403


def test_websocket_realtime_presence_live_edit_and_share_events(client: TestClient) -> None:
    alice_token, _ = login_as(client, "alice@ajaia.io")
    bob_token, _ = login_as(client, "bob@ajaia.io")

    # Create a new doc owned by Alice and share with Bob as editor
    doc = client.post(
        "/api/documents",
        headers=auth_headers(alice_token),
        json={"title": "Realtime WS Doc", "content_html": "<p>Start</p>"},
    ).json()
    doc_id = doc["id"]

    with client.websocket_connect(f"/api/ws?token={alice_token}") as ws_alice:
        hello_alice = ws_alice.receive_json()
        assert hello_alice["type"] == "connected"

        with client.websocket_connect(f"/api/ws?token={bob_token}") as ws_bob:
            hello_bob = ws_bob.receive_json()
            assert hello_bob["type"] == "connected"

            # Share via REST while Bob is connected -> Bob gets instant shares_updated
            share_res = client.post(
                f"/api/documents/{doc_id}/shares",
                headers=auth_headers(alice_token),
                json={"email": "bob@ajaia.io", "permission": "editor"},
            )
            assert share_res.status_code == 201

            bob_share_msg = ws_bob.receive_json()
            assert bob_share_msg["type"] == "shares_updated"
            assert bob_share_msg["document_id"] == doc_id

            # Drain Alice's shares_updated broadcast as well
            alice_share_msg = ws_alice.receive_json()
            assert alice_share_msg["type"] == "shares_updated"

            # Both join the document -> presence_update shows both active
            ws_alice.send_json({"type": "join_document", "document_id": doc_id})
            presence_1 = ws_alice.receive_json()
            assert presence_1["type"] == "presence_update"
            assert len(presence_1["active_users"]) == 1

            ws_bob.send_json({"type": "join_document", "document_id": doc_id})
            presence_alice_2 = ws_alice.receive_json()
            presence_bob_2 = ws_bob.receive_json()
            assert presence_alice_2["type"] == "presence_update"
            assert len(presence_alice_2["active_users"]) == 2
            assert len(presence_bob_2["active_users"]) == 2

            # Alice sends live_edit with unsafe script tag -> Bob receives sanitized HTML
            ws_alice.send_json(
                {
                    "type": "live_edit",
                    "document_id": doc_id,
                    "content_html": "<p>Live Hello</p><script>alert(1)</script>",
                }
            )
            live_msg = ws_bob.receive_json()
            assert live_msg["type"] == "live_edit"
            assert live_msg["document_id"] == doc_id
            assert "<p>Live Hello</p>" in live_msg["content_html"]
            assert "<script>" not in live_msg["content_html"]

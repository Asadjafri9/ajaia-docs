from html import escape
import io
from pathlib import Path
import re

import bleach
from docx import Document as DocxDocument
from fastapi import HTTPException, status
import markdown

MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_EXTENSIONS = {".txt", ".md", ".docx"}

ALLOWED_HTML_TAGS = [
    "p",
    "br",
    "h1",
    "h2",
    "h3",
    "strong",
    "b",
    "em",
    "i",
    "u",
    "ul",
    "ol",
    "li",
    "blockquote",
    "code",
    "pre",
    "a",
    "hr",
]

ALLOWED_HTML_ATTRIBUTES = {
    "a": ["href", "title", "target", "rel"],
}


def sanitize_html(html_content: str | None) -> str:
    """Sanitize rich-text HTML using an explicit tag/attribute allowlist."""
    if not html_content:
        return ""
    return bleach.clean(
        html_content,
        tags=ALLOWED_HTML_TAGS,
        attributes=ALLOWED_HTML_ATTRIBUTES,
        protocols=["http", "https", "mailto"],
        strip=True,
    )


def _decode_text(data: bytes) -> str:
    try:
        return data.decode("utf-8-sig")
    except UnicodeDecodeError:
        return data.decode("latin-1")


def _parse_txt(data: bytes) -> str:
    text = _decode_text(data).replace("\r\n", "\n").replace("\r", "\n").strip()
    if not text:
        return "<p></p>"

    paragraphs = re.split(r"\n{2,}", text)
    html_parts = []
    for paragraph in paragraphs:
        cleaned = paragraph.strip("\n")
        if not cleaned:
            continue
        escaped = escape(cleaned).replace("\n", "<br />")
        html_parts.append(f"<p>{escaped}</p>")

    return "\n".join(html_parts) if html_parts else "<p></p>"


def _parse_markdown(data: bytes) -> str:
    text = _decode_text(data)
    if not text.strip():
        return "<p></p>"
    return markdown.markdown(text, extensions=["extra", "sane_lists", "nl2br"])


def _render_docx_runs(para) -> str:
    if not para.runs:
        return escape(para.text or "")

    parts: list[str] = []
    for run in para.runs:
        text = run.text or ""
        if not text:
            continue
        rendered = escape(text).replace("\n", "<br />")
        if run.underline:
            rendered = f"<u>{rendered}</u>"
        if run.italic:
            rendered = f"<em>{rendered}</em>"
        if run.bold:
            rendered = f"<strong>{rendered}</strong>"
        parts.append(rendered)
    return "".join(parts)


def _detect_docx_list_type(para, style_name: str) -> str | None:
    lowered = style_name.lower()
    if "bullet" in lowered:
        return "ul"
    if "number" in lowered or "decimal" in lowered:
        return "ol"
    p_pr = getattr(para._p, "pPr", None)
    if p_pr is not None and getattr(p_pr, "numPr", None) is not None:
        return "ul"
    return None


def _parse_docx(data: bytes) -> str:
    try:
        doc = DocxDocument(io.BytesIO(data))
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Could not parse .docx file. The file may be corrupted or invalid.",
        ) from exc

    html_parts: list[str] = []
    open_list: str | None = None

    def close_list_if_open() -> None:
        nonlocal open_list
        if open_list is not None:
            html_parts.append(f"</{open_list}>")
            open_list = None

    for para in doc.paragraphs:
        inline_html = _render_docx_runs(para)
        if not inline_html.strip():
            continue

        style_name = para.style.name if para.style is not None and para.style.name else ""
        lower_style = style_name.lower()

        list_type = _detect_docx_list_type(para, style_name)
        if list_type is not None:
            if open_list != list_type:
                close_list_if_open()
                html_parts.append(f"<{list_type}>")
                open_list = list_type
            html_parts.append(f"<li>{inline_html}</li>")
            continue

        close_list_if_open()

        if lower_style in {"title", "heading 1"}:
            html_parts.append(f"<h1>{inline_html}</h1>")
        elif lower_style == "heading 2":
            html_parts.append(f"<h2>{inline_html}</h2>")
        elif lower_style == "heading 3":
            html_parts.append(f"<h3>{inline_html}</h3>")
        elif "quote" in lower_style:
            html_parts.append(f"<blockquote><p>{inline_html}</p></blockquote>")
        else:
            html_parts.append(f"<p>{inline_html}</p>")

    close_list_if_open()
    return "\n".join(html_parts) if html_parts else "<p></p>"


def parse_uploaded_file(filename: str | None, data: bytes) -> tuple[str, str]:
    """Validate and convert an uploaded .txt, .md, or .docx file into (title, sanitized_html)."""
    clean_name = Path(filename or "").name
    ext = Path(clean_name).suffix.lower()

    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported file type '{ext or 'unknown'}'. Allowed types: .txt, .md, .docx",
        )

    if len(data) > MAX_FILE_SIZE_BYTES:
        raise HTTPException(
            status_code=getattr(status, "HTTP_413_CONTENT_TOO_LARGE", 413),
            detail="File exceeds maximum allowed size of 5 MB",
        )

    default_title = (Path(clean_name).stem.strip() or "Untitled Document")[:255]

    if ext == ".txt":
        raw_html = _parse_txt(data)
    elif ext == ".md":
        raw_html = _parse_markdown(data)
    else:
        raw_html = _parse_docx(data)

    return default_title, sanitize_html(raw_html)

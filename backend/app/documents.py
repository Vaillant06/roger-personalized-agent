"""Image and PDF processing helpers for Roger."""

from __future__ import annotations

import base64
import re
import uuid
from pathlib import Path
from typing import Any

import fitz  # pymupdf

from .config import MAX_PDF_CHARS, MAX_SCANNED_PDF_PAGES, MAX_UPLOAD_BYTES, UPLOADS_DIR

IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".gif", ".bmp"}
PDF_EXTS = {".pdf"}


def _safe_filename(name: str) -> str:
    base = Path(name or "upload").name
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "_", base).strip("._")
    return cleaned[:80] or "upload"


def detect_file_type(filename: str, content_type: str | None) -> str | None:
    ext = Path(filename or "").suffix.lower()
    ctype = (content_type or "").lower()
    if ext in IMAGE_EXTS or ctype.startswith("image/"):
        return "image"
    if ext in PDF_EXTS or ctype == "application/pdf":
        return "pdf"
    return None


def extract_pdf_content(data: bytes) -> tuple[str, list[str], bool]:
    """Return (extracted_text, scanned_page_images_b64, is_scanned)."""
    doc = fitz.open(stream=data, filetype="pdf")
    try:
        chunks: list[str] = []
        total_chars = 0
        for idx, page in enumerate(doc, start=1):
            text = (page.get_text("text") or "").strip()
            if text:
                part = f"[Page {idx}]\n{text}"
                chunks.append(part)
                total_chars += len(part)
                if total_chars >= MAX_PDF_CHARS:
                    break
        joined = "\n\n".join(chunks)[:MAX_PDF_CHARS]
        if joined.strip():
            return joined, [], False

        # No selectable text: render first pages as PNGs for vision model.
        images_b64: list[str] = []
        for page in list(doc)[:MAX_SCANNED_PDF_PAGES]:
            rect = page.rect
            max_dim = max(rect.width, rect.height, 1.0)
            scale = min(2.0, 1280.0 / max_dim)
            pix = page.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False)
            images_b64.append(base64.b64encode(pix.tobytes("png")).decode("ascii"))
        return "", images_b64, bool(images_b64)
    finally:
        doc.close()


def read_image_b64(file_path: Path) -> str:
    return base64.b64encode(file_path.read_bytes()).decode("ascii")


def process_upload(
    *,
    filename: str,
    content_type: str | None,
    data: bytes,
    temporary: bool = False,
) -> dict[str, Any]:
    """Validate and process an uploaded image or PDF."""
    if len(data) == 0:
        raise ValueError("Uploaded file is empty.")
    if len(data) > MAX_UPLOAD_BYTES:
        raise ValueError("File exceeds 25 MB limit.")

    file_type = detect_file_type(filename, content_type)
    if not file_type:
        raise ValueError("Only image files (PNG, JPG, WEBP, GIF) and PDFs are supported.")

    safe_name = _safe_filename(filename)
    att_id = uuid.uuid4().hex
    extracted_text = ""
    is_scanned_pdf = False
    images_b64: list[str] = []

    if file_type == "image":
        images_b64 = [base64.b64encode(data).decode("ascii")]
    else:
        extracted_text, images_b64, is_scanned_pdf = extract_pdf_content(data)

    file_path_str = ""
    if not temporary:
        UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
        dest = UPLOADS_DIR / f"{att_id}_{safe_name}"
        dest.write_bytes(data)
        file_path_str = str(dest)

    return {
        "id": att_id,
        "filename": Path(filename or safe_name).name,
        "file_type": file_type,
        "file_path": file_path_str,
        "size_bytes": len(data),
        "extracted_text": extracted_text,
        "is_scanned_pdf": is_scanned_pdf,
        "images_b64": images_b64,
    }

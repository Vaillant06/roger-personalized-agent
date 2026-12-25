"""Application configuration and filesystem paths."""

from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = Path(os.environ.get("ROGER_DATA_DIR", BASE_DIR / "data"))
UPLOADS_DIR = Path(os.environ.get("ROGER_UPLOADS_DIR", BASE_DIR / "uploads"))
STATIC_DIR = Path(os.environ.get("ROGER_STATIC_DIR", BASE_DIR / "frontend" / "dist"))
DB_PATH = DATA_DIR / "chats.db"

OLLAMA_URL = os.environ.get("ROGER_OLLAMA_URL", "http://127.0.0.1:11434").rstrip("/")
CODER_MODEL = os.environ.get("ROGER_CODER_MODEL", "qwen2.5-coder:3b")
VISION_MODEL = os.environ.get("ROGER_VISION_MODEL", "qwen2.5vl:3b")

MAX_UPLOAD_BYTES = 25 * 1024 * 1024  # 25 MB
MAX_HISTORY_MESSAGES = 14
MAX_PDF_CHARS = 7000
MAX_WEB_CHARS = 5000
MAX_SCANNED_PDF_PAGES = 2

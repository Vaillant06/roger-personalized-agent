"""SQLite persistence for Roger chats, messages, attachments, and profile."""

from __future__ import annotations

import json
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Iterator

from .config import DATA_DIR, DB_PATH, UPLOADS_DIR


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def init_db() -> None:
    """Create directories, tables, and default profile row if missing."""
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    UPLOADS_DIR.mkdir(parents=True, exist_ok=True)
    with get_conn() as conn:
        conn.executescript(
            """
            PRAGMA foreign_keys = ON;

            CREATE TABLE IF NOT EXISTS profile (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                display_name TEXT NOT NULL DEFAULT 'User',
                about_user TEXT NOT NULL DEFAULT '',
                tone TEXT NOT NULL DEFAULT 'default',
                theme TEXT NOT NULL DEFAULT 'dark',
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS chats (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS messages (
                id TEXT PRIMARY KEY,
                chat_id TEXT NOT NULL,
                role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
                content TEXT NOT NULL,
                model_used TEXT NOT NULL DEFAULT '',
                tokens_used INTEGER NOT NULL DEFAULT 0,
                elapsed_ms INTEGER NOT NULL DEFAULT 0,
                sources_json TEXT NOT NULL DEFAULT '[]',
                attachments_json TEXT NOT NULL DEFAULT '[]',
                created_at TEXT NOT NULL,
                FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS attachments (
                id TEXT PRIMARY KEY,
                chat_id TEXT,
                message_id TEXT,
                filename TEXT NOT NULL,
                file_type TEXT NOT NULL,
                file_path TEXT NOT NULL,
                size_bytes INTEGER NOT NULL DEFAULT 0,
                extracted_text TEXT NOT NULL DEFAULT '',
                is_scanned_pdf INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL,
                FOREIGN KEY (chat_id) REFERENCES chats(id) ON DELETE SET NULL,
                FOREIGN KEY (message_id) REFERENCES messages(id) ON DELETE SET NULL
            );
            """
        )
        cols = {r["name"] for r in conn.execute("PRAGMA table_info(profile)").fetchall()}
        if "tone" not in cols:
            conn.execute("ALTER TABLE profile ADD COLUMN tone TEXT NOT NULL DEFAULT 'default'")
        conn.execute(
            """
            INSERT OR IGNORE INTO profile (id, display_name, about_user, tone, theme, updated_at)
            VALUES (1, 'User', '', 'default', 'dark', ?)
            """,
            (_now_iso(),),
        )


@contextmanager
def get_conn() -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def get_profile() -> dict[str, Any]:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT display_name, about_user, tone, theme, updated_at FROM profile WHERE id = 1"
        ).fetchone()
        return (
            dict(row)
            if row
            else {"display_name": "User", "about_user": "", "tone": "default", "theme": "dark"}
        )


def update_profile(
    display_name: str, about_user: str, theme: str, tone: str = "default"
) -> dict[str, Any]:
    clean_name = (display_name or "User").strip()[:60] or "User"
    clean_about = (about_user or "").strip()[:1500]
    clean_tone = tone if tone in {"default", "concise", "detailed"} else "default"
    clean_theme = "light" if theme == "light" else "dark"
    with get_conn() as conn:
        conn.execute(
            """
            UPDATE profile
            SET display_name = ?, about_user = ?, tone = ?, theme = ?, updated_at = ?
            WHERE id = 1
            """,
            (clean_name, clean_about, clean_tone, clean_theme, _now_iso()),
        )
    return get_profile()


def list_chats() -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            "SELECT id, title, created_at, updated_at FROM chats ORDER BY updated_at DESC"
        ).fetchall()
        return [dict(r) for r in rows]


def create_chat(title: str = "New Chat") -> dict[str, Any]:
    chat_id = uuid.uuid4().hex
    now = _now_iso()
    clean_title = (title or "New Chat").strip()[:80] or "New Chat"
    with get_conn() as conn:
        conn.execute(
            "INSERT INTO chats (id, title, created_at, updated_at) VALUES (?, ?, ?, ?)",
            (chat_id, clean_title, now, now),
        )
    return {"id": chat_id, "title": clean_title, "created_at": now, "updated_at": now}


def get_chat(chat_id: str) -> dict[str, Any] | None:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT id, title, created_at, updated_at FROM chats WHERE id = ?",
            (chat_id,),
        ).fetchone()
        return dict(row) if row else None


def rename_chat(chat_id: str, title: str) -> dict[str, Any] | None:
    clean_title = (title or "").strip()[:80]
    if not clean_title:
        return None
    with get_conn() as conn:
        cur = conn.execute(
            "UPDATE chats SET title = ?, updated_at = ? WHERE id = ?",
            (clean_title, _now_iso(), chat_id),
        )
        if cur.rowcount == 0:
            return None
    return get_chat(chat_id)


def delete_chat(chat_id: str) -> bool:
    with get_conn() as conn:
        cur = conn.execute("DELETE FROM chats WHERE id = ?", (chat_id,))
        return cur.rowcount > 0


def get_messages(chat_id: str) -> list[dict[str, Any]]:
    with get_conn() as conn:
        rows = conn.execute(
            """
            SELECT id, chat_id, role, content, model_used, tokens_used, elapsed_ms,
                   sources_json, attachments_json, created_at
            FROM messages
            WHERE chat_id = ?
            ORDER BY created_at ASC
            """,
            (chat_id,),
        ).fetchall()
    result = []
    for r in rows:
        item = dict(r)
        item["sources"] = json.loads(item.pop("sources_json") or "[]")
        item["attachments"] = json.loads(item.pop("attachments_json") or "[]")
        result.append(item)
    return result


def add_message(
    chat_id: str,
    role: str,
    content: str,
    *,
    model_used: str = "",
    tokens_used: int = 0,
    elapsed_ms: int = 0,
    sources: list[dict[str, str]] | None = None,
    attachments: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    msg_id = uuid.uuid4().hex
    now = _now_iso()
    sources_list = sources or []
    attachments_list = attachments or []
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO messages
            (id, chat_id, role, content, model_used, tokens_used, elapsed_ms, sources_json, attachments_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                msg_id,
                chat_id,
                role,
                content,
                model_used,
                tokens_used,
                elapsed_ms,
                json.dumps(sources_list),
                json.dumps(attachments_list),
                now,
            ),
        )
        conn.execute("UPDATE chats SET updated_at = ? WHERE id = ?", (now, chat_id))
    return {
        "id": msg_id,
        "chat_id": chat_id,
        "role": role,
        "content": content,
        "model_used": model_used,
        "tokens_used": tokens_used,
        "elapsed_ms": elapsed_ms,
        "sources": sources_list,
        "attachments": attachments_list,
        "created_at": now,
    }


def save_attachment_record(
    *,
    attachment_id: str,
    filename: str,
    file_type: str,
    file_path: str,
    size_bytes: int,
    extracted_text: str = "",
    is_scanned_pdf: bool = False,
) -> dict[str, Any]:
    now = _now_iso()
    with get_conn() as conn:
        conn.execute(
            """
            INSERT INTO attachments
            (id, filename, file_type, file_path, size_bytes, extracted_text, is_scanned_pdf, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                attachment_id,
                filename,
                file_type,
                file_path,
                size_bytes,
                extracted_text,
                1 if is_scanned_pdf else 0,
                now,
            ),
        )
    return {
        "id": attachment_id,
        "filename": filename,
        "file_type": file_type,
        "file_path": file_path,
        "size_bytes": size_bytes,
        "extracted_text": extracted_text,
        "is_scanned_pdf": is_scanned_pdf,
        "created_at": now,
    }


def get_attachments_by_ids(attachment_ids: list[str]) -> list[dict[str, Any]]:
    if not attachment_ids:
        return []
    placeholders = ",".join("?" for _ in attachment_ids)
    with get_conn() as conn:
        rows = conn.execute(
            f"SELECT * FROM attachments WHERE id IN ({placeholders})",
            tuple(attachment_ids),
        ).fetchall()
    return [dict(r) for r in rows]


def link_attachments(attachment_ids: list[str], chat_id: str, message_id: str) -> None:
    if not attachment_ids:
        return
    placeholders = ",".join("?" for _ in attachment_ids)
    with get_conn() as conn:
        conn.execute(
            f"UPDATE attachments SET chat_id = ?, message_id = ? WHERE id IN ({placeholders})",
            (chat_id, message_id, *attachment_ids),
        )


def list_uploads_summary() -> dict[str, Any]:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT COUNT(*) AS count, COALESCE(SUM(size_bytes), 0) AS total_bytes FROM attachments"
        ).fetchone()
    return {"count": int(row["count"]), "total_bytes": int(row["total_bytes"])}


def clear_all_uploads() -> dict[str, int]:
    """Delete all uploaded files from uploads/ and clear attachment records."""
    deleted_files = 0
    with get_conn() as conn:
        rows = conn.execute("SELECT file_path FROM attachments").fetchall()
        for row in rows:
            p = Path(row["file_path"])
            if p.is_file():
                p.unlink(missing_ok=True)
                deleted_files += 1
        conn.execute("DELETE FROM attachments")
    # Also clean any stray files in UPLOADS_DIR (including temporary-chat uploads).
    if UPLOADS_DIR.is_dir():
        for entry in UPLOADS_DIR.iterdir():
            if entry.is_file():
                entry.unlink(missing_ok=True)
                deleted_files += 1
    return {"deleted_files": deleted_files}

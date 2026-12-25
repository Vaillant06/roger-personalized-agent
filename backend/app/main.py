"""FastAPI server for Roger local AI chat application."""

from __future__ import annotations

import asyncio
import json
import time
from pathlib import Path
from typing import Any

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from . import db
from .config import CODER_MODEL, MAX_WEB_CHARS, STATIC_DIR, VISION_MODEL
from .documents import process_upload, read_image_b64
from .ollama_client import build_system_prompt, check_ollama_health, resolve_model, stream_ollama_chat
from .web import check_online, extract_urls, fetch_url_text, search_web, should_run_web_search

app = FastAPI(title="Roger Local AI Agent")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
def _startup() -> None:
    db.init_db()


class ProfileUpdate(BaseModel):
    display_name: str
    about_user: str = ""
    tone: str = "default"
    theme: str = "dark"


class ChatCreate(BaseModel):
    title: str = "New Chat"


class ChatRename(BaseModel):
    title: str


class TempAttachment(BaseModel):
    id: str = ""
    filename: str
    file_type: str
    extracted_text: str = ""
    is_scanned_pdf: bool = False
    images_b64: list[str] = []


class HistoryItem(BaseModel):
    role: str
    content: str


class ChatStreamRequest(BaseModel):
    chat_id: str | None = None
    message: str
    model_mode: str = "auto"
    web_search: bool = True
    temporary: bool = False
    attachment_ids: list[str] = []
    temp_attachments: list[TempAttachment] = []
    temp_history: list[HistoryItem] = []


def _sse(event: str, payload: dict[str, Any]) -> str:
    return f"event: {event}\ndata: {json.dumps(payload)}\n\n"


def _make_title(text: str, attachments: list[dict[str, Any]]) -> str:
    clean = " ".join((text or "").strip().split())
    if clean:
        return clean[:48] + ("..." if len(clean) > 48 else "")
    if attachments:
        return f"About {attachments[0]['filename']}"[:48]
    return "New Chat"


@app.get("/api/health")
async def health() -> dict[str, Any]:
    ollama_info, online = await asyncio.gather(check_ollama_health(), check_online())
    return {
        "ok": ollama_info["reachable"],
        "ollama": ollama_info,
        "online": online,
        "models": {"coder": CODER_MODEL, "vision": VISION_MODEL},
    }


@app.get("/api/profile")
def get_profile() -> dict[str, Any]:
    profile = db.get_profile()
    profile["uploads"] = db.list_uploads_summary()
    return profile


@app.put("/api/profile")
def put_profile(body: ProfileUpdate) -> dict[str, Any]:
    updated = db.update_profile(body.display_name, body.about_user, body.theme, body.tone)
    updated["uploads"] = db.list_uploads_summary()
    return updated


@app.delete("/api/uploads")
def delete_uploads() -> dict[str, Any]:
    res = db.clear_all_uploads()
    return {"ok": True, **res, "uploads": db.list_uploads_summary()}


@app.get("/api/chats")
def list_chats() -> dict[str, Any]:
    return {"chats": db.list_chats()}


@app.post("/api/chats")
def create_chat(body: ChatCreate) -> dict[str, Any]:
    return db.create_chat(body.title)


@app.patch("/api/chats/{chat_id}")
def rename_chat(chat_id: str, body: ChatRename) -> dict[str, Any]:
    chat = db.rename_chat(chat_id, body.title)
    if not chat:
        raise HTTPException(status_code=404, detail="Chat not found or invalid title.")
    return chat


@app.delete("/api/chats/{chat_id}")
def delete_chat(chat_id: str) -> dict[str, Any]:
    if not db.delete_chat(chat_id):
        raise HTTPException(status_code=404, detail="Chat not found.")
    return {"ok": True}


@app.get("/api/chats/{chat_id}/messages")
def get_chat_messages(chat_id: str) -> dict[str, Any]:
    chat = db.get_chat(chat_id)
    if not chat:
        raise HTTPException(status_code=404, detail="Chat not found.")
    return {"chat": chat, "messages": db.get_messages(chat_id)}


@app.post("/api/upload")
async def upload_file(
    file: UploadFile = File(...),
    temporary: str = Form("false"),
) -> dict[str, Any]:
    data = await file.read()
    is_temp = temporary.lower() in {"1", "true", "yes"}
    try:
        processed = process_upload(
            filename=file.filename or "upload",
            content_type=file.content_type,
            data=data,
            temporary=is_temp,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from None

    if not is_temp:
        db.save_attachment_record(
            attachment_id=processed["id"],
            filename=processed["filename"],
            file_type=processed["file_type"],
            file_path=processed["file_path"],
            size_bytes=processed["size_bytes"],
            extracted_text=processed["extracted_text"],
            is_scanned_pdf=processed["is_scanned_pdf"],
        )

    # Return images_b64 only for temporary uploads (not persisted to DB).
    return {
        "id": processed["id"],
        "filename": processed["filename"],
        "file_type": processed["file_type"],
        "size_bytes": processed["size_bytes"],
        "extracted_text": processed["extracted_text"] if is_temp else "",
        "is_scanned_pdf": processed["is_scanned_pdf"],
        "images_b64": processed["images_b64"] if is_temp else [],
    }


@app.post("/api/chat/stream")
async def chat_stream(body: ChatStreamRequest, request: Request) -> StreamingResponse:
    prompt_text = (body.message or "").strip()
    if not prompt_text and not body.attachment_ids and not body.temp_attachments:
        raise HTTPException(status_code=400, detail="Message or attachment is required.")

    async def event_generator():
        t_start = time.perf_counter()
        chat_id = body.chat_id
        chat_title = None
        sources: list[dict[str, str]] = []
        web_context = ""
        images_b64: list[str] = []
        doc_blocks: list[str] = []
        attachment_meta: list[dict[str, Any]] = []
        history: list[dict[str, Any]] = []

        try:
            # 1. Load attachments (either from SQLite for persistent chats or payload for temp chats).
            if body.temporary:
                for att in body.temp_attachments:
                    attachment_meta.append(
                        {"id": att.id, "filename": att.filename, "file_type": att.file_type}
                    )
                    if att.images_b64:
                        images_b64.extend(att.images_b64)
                    if att.extracted_text:
                        doc_blocks.append(f"[Attached PDF: {att.filename}]\n{att.extracted_text}")
                history = [{"role": h.role, "content": h.content} for h in body.temp_history]
            else:
                if not chat_id:
                    created = db.create_chat("New Chat")
                    chat_id = created["id"]
                    chat_title = created["title"]
                elif not db.get_chat(chat_id):
                    raise ValueError("Selected chat no longer exists.")

                history = db.get_messages(chat_id)
                db_atts = db.get_attachments_by_ids(body.attachment_ids)
                for att in db_atts:
                    attachment_meta.append(
                        {
                            "id": att["id"],
                            "filename": att["filename"],
                            "file_type": att["file_type"],
                        }
                    )
                    if att["file_type"] == "image":
                        p = Path(att["file_path"])
                        if p.is_file():
                            images_b64.append(read_image_b64(p))
                    elif att["file_type"] == "pdf":
                        if att["extracted_text"]:
                            doc_blocks.append(
                                f"[Attached PDF: {att['filename']}]\n{att['extracted_text']}"
                            )
                        elif att["is_scanned_pdf"]:
                            p = Path(att["file_path"])
                            if p.is_file():
                                from .documents import extract_pdf_content

                                _, rendered_pages, _ = extract_pdf_content(p.read_bytes())
                                images_b64.extend(rendered_pages)

                user_msg = db.add_message(
                    chat_id,
                    "user",
                    prompt_text or f"Uploaded {', '.join(a['filename'] for a in attachment_meta)}",
                    attachments=attachment_meta,
                )
                db.link_attachments(body.attachment_ids, chat_id, user_msg["id"])

                # Auto-name new chat from the first message context.
                if len(history) == 0:
                    new_title = _make_title(prompt_text, attachment_meta)
                    db.rename_chat(chat_id, new_title)
                    chat_title = new_title

            yield _sse("meta", {"chat_id": chat_id, "title": chat_title, "temporary": body.temporary})

            # 2. Automatic URL detection or live web search (only when online).
            urls = extract_urls(prompt_text)
            if urls or should_run_web_search(prompt_text, bool(attachment_meta), urls, body.web_search):
                online = await check_online()
                if not online:
                    yield _sse("status", {"status": "Offline — using local knowledge only"})
                elif urls:
                    yield _sse("status", {"status": f"Reading {len(urls)} URL(s)..."})
                    pages = await asyncio.gather(*(fetch_url_text(u) for u in urls))
                    parts = []
                    for page in pages:
                        if page:
                            sources.append({"title": page["title"], "url": page["url"]})
                            parts.append(f"URL: {page['url']} ({page['title']})\n{page['text']}")
                    web_context = "\n\n".join(parts)[:MAX_WEB_CHARS]
                else:
                    yield _sse("status", {"status": "Searching the web..."})
                    try:
                        sources, web_context = await search_web(prompt_text)
                    except Exception:
                        yield _sse("status", {"status": "Web search unavailable — answering locally"})

            # 3. Pick model and build prompt.
            chosen_model, routing_note = resolve_model(body.model_mode, bool(images_b64))
            if routing_note:
                yield _sse("status", {"status": routing_note})
            else:
                label = "Analyzing image" if images_b64 else "Thinking"
                yield _sse("status", {"status": f"{label} with {chosen_model}..."})

            profile = db.get_profile()
            system_prompt = build_system_prompt(profile, bool(web_context), bool(doc_blocks))

            user_parts: list[str] = []
            if doc_blocks:
                user_parts.append("Attached document content:\n" + "\n\n".join(doc_blocks))
            if web_context:
                user_parts.append("Live web context:\n" + web_context)
            user_parts.append(prompt_text or "Please explain the attached file(s).")
            full_prompt = "\n\n---\n\n".join(user_parts)
            num_ctx = 8192 if (web_context or doc_blocks) else 4096

            # 4. Stream Ollama response.
            collected: list[str] = []
            tokens_used = 0
            async for ev in stream_ollama_chat(
                model=chosen_model,
                system_prompt=system_prompt,
                history=history,
                user_content=full_prompt,
                images_b64=images_b64,
                num_ctx=num_ctx,
            ):
                if await request.is_disconnected():
                    break
                if ev["type"] == "token":
                    collected.append(ev["token"])
                    yield _sse("token", {"token": ev["token"], "model": chosen_model})
                elif ev["type"] == "done":
                    tokens_used = ev["tokens_used"]

            reply_text = "".join(collected).strip()
            elapsed_ms = int((time.perf_counter() - t_start) * 1000)

            if reply_text and not body.temporary and chat_id:
                db.add_message(
                    chat_id,
                    "assistant",
                    reply_text,
                    model_used=chosen_model,
                    tokens_used=tokens_used,
                    elapsed_ms=elapsed_ms,
                    sources=sources,
                )

            yield _sse(
                "done",
                {
                    "chat_id": chat_id,
                    "model_used": chosen_model,
                    "tokens_used": tokens_used,
                    "elapsed_ms": elapsed_ms,
                    "sources": sources,
                },
            )
        except asyncio.CancelledError:
            return
        except Exception as exc:
            yield _sse("error", {"error": str(exc)})

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


# Serve built React frontend in production / Docker.
if STATIC_DIR.is_dir():
    assets_dir = STATIC_DIR / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            return JSONResponse({"detail": "Not found"}, status_code=404)
        candidate = STATIC_DIR / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(STATIC_DIR / "index.html")

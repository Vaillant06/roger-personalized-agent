"""Ollama streaming client, model auto-routing, and prompt assembly."""

from __future__ import annotations

import json
import time
from typing import Any, AsyncIterator

import httpx

from .config import CODER_MODEL, MAX_HISTORY_MESSAGES, OLLAMA_URL, VISION_MODEL

ALLOWED_MODES = {"auto", CODER_MODEL, VISION_MODEL}


def resolve_model(requested_mode: str, has_images: bool) -> tuple[str, str | None]:
    """Select the model for this turn and return (model_name, routing_note)."""
    mode = requested_mode if requested_mode in ALLOWED_MODES else "auto"
    if mode == "auto":
        return (VISION_MODEL, None) if has_images else (CODER_MODEL, None)
    if has_images and mode != VISION_MODEL:
        return (
            VISION_MODEL,
            f"Switched to {VISION_MODEL} because an image/scanned PDF was attached.",
        )
    return mode, None


def build_system_prompt(profile: dict[str, Any], has_web: bool, has_docs: bool) -> str:
    name = (profile.get("display_name") or "User").strip()
    about = (profile.get("about_user") or "").strip()
    tone = (profile.get("tone") or "default").strip().lower()
    parts = [
        "You are Roger, a helpful, accurate local AI assistant.",
        f"The user's name is {name}. Address them as {name} when natural.",
    ]
    if about:
        parts.append(f"About {name}: {about}")
    if tone == "concise":
        parts.append(
            "Response length: Keep replies concise, direct, and brief without unnecessary filler."
        )
    elif tone == "detailed":
        parts.append(
            "Response length: Give thorough, detailed explanations with clear steps and examples."
        )
    else:
        parts.append("Keep answers clear, balanced, and well-structured.")
    parts.append("Format code in fenced markdown blocks with the language name.")
    if has_docs:
        parts.append("Use the attached document or image content directly and cite details accurately.")
    if has_web:
        parts.append(
            "Use the provided live website/search context to answer up-to-date questions and mention source URLs when helpful."
        )
    return "\n".join(parts)


async def check_ollama_health() -> dict[str, Any]:
    try:
        async with httpx.AsyncClient(timeout=2.5) as client:
            resp = await client.get(f"{OLLAMA_URL}/api/tags")
            resp.raise_for_status()
            models = [m.get("name", "") for m in resp.json().get("models", [])]
            return {"reachable": True, "models": models}
    except Exception as exc:
        return {"reachable": False, "models": [], "error": str(exc)}


async def stream_ollama_chat(
    *,
    model: str,
    system_prompt: str,
    history: list[dict[str, Any]],
    user_content: str,
    images_b64: list[str],
    num_ctx: int = 4096,
) -> AsyncIterator[dict[str, Any]]:
    """Stream tokens and final token/timing stats from Ollama /api/chat."""
    messages: list[dict[str, Any]] = [{"role": "system", "content": system_prompt}]
    for item in history[-MAX_HISTORY_MESSAGES:]:
        role = item.get("role")
        content = (item.get("content") or "").strip()
        if role in {"user", "assistant"} and content:
            messages.append({"role": role, "content": content})

    current_msg: dict[str, Any] = {"role": "user", "content": user_content}
    if images_b64:
        current_msg["images"] = images_b64
    messages.append(current_msg)

    payload = {
        "model": model,
        "messages": messages,
        "stream": True,
        "options": {"num_ctx": num_ctx},
    }

    t0 = time.perf_counter()
    timeout = httpx.Timeout(connect=10.0, read=180.0, write=30.0, pool=10.0)
    async with httpx.AsyncClient(timeout=timeout) as client:
        async with client.stream("POST", f"{OLLAMA_URL}/api/chat", json=payload) as resp:
            if resp.status_code >= 400:
                body = (await resp.aread()).decode("utf-8", errors="replace")
                raise RuntimeError(f"Ollama returned HTTP {resp.status_code}: {body[:200]}")
            async for line in resp.aiter_lines():
                if not line:
                    continue
                data = json.loads(line)
                if "error" in data:
                    raise RuntimeError(str(data["error"]))
                token = (data.get("message") or {}).get("content") or ""
                if token:
                    yield {"type": "token", "token": token}
                if data.get("done"):
                    prompt_tokens = int(data.get("prompt_eval_count") or 0)
                    eval_tokens = int(data.get("eval_count") or 0)
                    elapsed_ms = int((time.perf_counter() - t0) * 1000)
                    yield {
                        "type": "done",
                        "tokens_used": prompt_tokens + eval_tokens,
                        "prompt_tokens": prompt_tokens,
                        "completion_tokens": eval_tokens,
                        "elapsed_ms": elapsed_ms,
                    }
                    return

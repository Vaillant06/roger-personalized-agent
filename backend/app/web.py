"""Internet connectivity check, URL extraction, and live web search."""

from __future__ import annotations

import asyncio
import re
from typing import Any
from urllib.parse import urlparse

import httpx
import trafilatura
from bs4 import BeautifulSoup
from ddgs import DDGS

from .config import MAX_WEB_CHARS

URL_RE = re.compile(r"https?://[^\s<>\]\)\"']+")
GREETING_RE = re.compile(r"^(hi|hello|hey|yo|thanks|thank you|ok|okay|bye)[!.? ]*$", re.IGNORECASE)


def extract_urls(text: str) -> list[str]:
    """Extract unique HTTP(S) URLs from user text."""
    seen: set[str] = set()
    urls: list[str] = []
    for match in URL_RE.findall(text or ""):
        clean = match.rstrip(".,;:!?")
        parsed = urlparse(clean)
        if parsed.scheme in {"http", "https"} and parsed.netloc and clean not in seen:
            seen.add(clean)
            urls.append(clean)
    return urls[:3]


async def check_online() -> bool:
    """Quick connectivity check via reliable TCP/HTTPS endpoints."""
    for host, port in (("1.1.1.1", 443), ("8.8.8.8", 443)):
        try:
            _, writer = await asyncio.wait_for(asyncio.open_connection(host, port), timeout=2.0)
            writer.close()
            await writer.wait_closed()
            return True
        except Exception:
            continue
    return False


def _clean_html(html: str) -> str:
    extracted = trafilatura.extract(html, include_comments=False, include_tables=True)
    if extracted and extracted.strip():
        return extracted.strip()
    soup = BeautifulSoup(html, "html.parser")
    for tag in soup(["script", "style", "noscript", "nav", "footer", "header"]):
        tag.decompose()
    lines = [line.strip() for line in soup.get_text("\n").splitlines() if line.strip()]
    return "\n".join(lines)


async def fetch_url_text(url: str, max_chars: int = 2500) -> dict[str, str] | None:
    """Fetch and extract readable text from a single URL."""
    try:
        async with httpx.AsyncClient(
            timeout=8.0,
            follow_redirects=True,
            headers={"User-Agent": "Mozilla/5.0 (compatible; RogerLocalAgent/1.0)"},
        ) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            ctype = (resp.headers.get("content-type") or "").lower()
            if "text/html" in ctype or "xhtml" in ctype:
                text = _clean_html(resp.text)
                soup = BeautifulSoup(resp.text, "html.parser")
                title = (soup.title.string or url).strip() if soup.title and soup.title.string else url
            elif "text/" in ctype or "json" in ctype:
                text = resp.text.strip()
                title = url
            else:
                return None
            if not text:
                return None
            return {"title": title[:120], "url": url, "text": text[:max_chars]}
    except Exception:
        return None


def _wikipedia_fallback(query: str, max_results: int = 3) -> list[dict[str, str]]:
    """Fallback factual search via Wikipedia API when search engines throttle/reset."""
    try:
        resp = httpx.get(
            "https://en.wikipedia.org/w/api.php",
            params={
                "action": "query",
                "list": "search",
                "srsearch": query,
                "srlimit": max_results,
                "format": "json",
            },
            headers={"User-Agent": "RogerLocalAgent/1.0"},
            timeout=6.0,
        )
        resp.raise_for_status()
        hits = resp.json().get("query", {}).get("search", [])
        results: list[dict[str, str]] = []
        for h in hits:
            title = (h.get("title") or "").strip()
            snippet_html = h.get("snippet") or ""
            snippet = BeautifulSoup(snippet_html, "html.parser").get_text(" ", strip=True)
            if title:
                url = f"https://en.wikipedia.org/wiki/{title.replace(' ', '_')}"
                results.append({"title": title[:140], "url": url, "snippet": snippet[:500]})
        return results
    except Exception:
        return []


def _ddgs_search_sync(query: str, max_results: int = 4) -> list[dict[str, str]]:
    for backend in ("yandex", "auto", "brave", "yahoo"):
        try:
            results: list[dict[str, str]] = []
            for item in DDGS().text(query, max_results=max_results, backend=backend):
                url = (item.get("href") or item.get("link") or "").strip()
                title = (item.get("title") or url).strip()
                snippet = (item.get("body") or item.get("snippet") or "").strip()
                if url and (title or snippet):
                    results.append({"title": title[:140], "url": url, "snippet": snippet[:500]})
            if results:
                return results
        except Exception:
            continue
    return _wikipedia_fallback(query, max_results=min(max_results, 3))


async def search_web(query: str, max_results: int = 4) -> tuple[list[dict[str, str]], str]:
    """Run live DuckDuckGo search and optionally enrich top result with page text."""
    results = await asyncio.to_thread(_ddgs_search_sync, query, max_results)
    if not results:
        return [], ""

    # Fetch top 1 page excerpt for richer grounding if available.
    top_page = await fetch_url_text(results[0]["url"], max_chars=1600)
    lines: list[str] = []
    sources: list[dict[str, str]] = []
    for idx, res in enumerate(results, start=1):
        sources.append({"title": res["title"], "url": res["url"]})
        block = f"[{idx}] {res['title']} ({res['url']})\nSummary: {res['snippet']}"
        if idx == 1 and top_page and top_page["text"]:
            block += f"\nPage excerpt:\n{top_page['text']}"
        lines.append(block)
    return sources, "\n\n".join(lines)[:MAX_WEB_CHARS]


def should_run_web_search(prompt: str, has_attachments: bool, urls: list[str], web_enabled: bool) -> bool:
    if not web_enabled or urls:
        return False
    clean = (prompt or "").strip()
    if len(clean) < 4 or GREETING_RE.match(clean):
        return False
    if has_attachments:
        lower = clean.lower()
        return any(k in lower for k in ("search", "latest", "online", "look up", "web", "current"))
    return True

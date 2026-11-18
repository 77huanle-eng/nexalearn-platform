"""
Web Search Tool & Page Fetcher
Thu thập dữ liệu web thực tế qua n8n `smart_crawler`, fallback sang tìm kiếm HTTP trực tiếp
(DuckDuckGo / Wikipedia / arXiv + r.jina.ai) và tổng hợp bằng `LLMService(tier="fast")`,
sau đó lưu `Source` vào MySQL (chống trùng lặp theo `url_hash`).
"""
import hashlib
import ipaddress
import logging
import re
import socket
import xml.etree.ElementTree as ET
from datetime import datetime
from typing import Any, Dict, List, Optional
from urllib.parse import parse_qs, quote_plus, unquote, urlparse

import httpx
from bs4 import BeautifulSoup

from app.db.session import get_db_context
from app.models.source import Source
from app.services.llm_service import LLMService
from app.services.n8n_ai_bridge import trigger_n8n_claude

logger = logging.getLogger(__name__)

_HTTP_HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/124.0.0.0 Safari/537.36 NexaLearnSearch/2.0"
    ),
    "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
}


def _decode_ddg_url(raw_href: str) -> str:
    """Giải mã URL đích thực tế từ link chuyển hướng của DuckDuckGo."""
    if not raw_href:
        return ""
    if raw_href.startswith("//"):
        raw_href = "https:" + raw_href
    parsed = urlparse(raw_href)
    if "duckduckgo.com" in parsed.netloc and parsed.path.startswith("/l/"):
        uddg = parse_qs(parsed.query).get("uddg")
        if uddg and uddg[0]:
            return unquote(uddg[0])
    return raw_href


def _is_public_http_url(url: str) -> bool:
    """Kiểm tra URL http/https hợp lệ và chặn IP nội bộ/loopback (chống SSRF)."""
    try:
        parsed = urlparse((url or "").strip())
        if parsed.scheme not in ("http", "https") or not parsed.hostname:
            return False
        host = parsed.hostname.strip().lower()
        if host in ("localhost", "localhost.localdomain") or host.endswith((".local", ".internal")):
            return False
        try:
            ip_obj = ipaddress.ip_address(host)
            return not (
                ip_obj.is_private
                or ip_obj.is_loopback
                or ip_obj.is_link_local
                or ip_obj.is_multicast
                or ip_obj.is_reserved
                or ip_obj.is_unspecified
            )
        except ValueError:
            pass
        for entry in socket.getaddrinfo(host, None):
            ip_str = entry[4][0].split("%")[0]
            ip_obj = ipaddress.ip_address(ip_str)
            if (
                ip_obj.is_private
                or ip_obj.is_loopback
                or ip_obj.is_link_local
                or ip_obj.is_multicast
                or ip_obj.is_reserved
                or ip_obj.is_unspecified
            ):
                return False
        return True
    except Exception:
        return False


def _fetch_jina_excerpt(url: str, max_chars: int = 2500) -> str:
    """Lấy nội dung Markdown sạch của URL qua `r.jina.ai` hoặc fallback HTML trực tiếp."""
    if not _is_public_http_url(url):
        return ""
    try:
        with httpx.Client(timeout=8.0, follow_redirects=True, headers=_HTTP_HEADERS) as client:
            res = client.get(f"https://r.jina.ai/{url}", headers={"Accept": "text/plain"})
            if res.status_code == 200 and len(res.text.strip()) > 80:
                return re.sub(r"\s+", " ", res.text).strip()[:max_chars]
    except Exception:
        pass

    try:
        with httpx.Client(timeout=8.0, follow_redirects=True, headers=_HTTP_HEADERS) as client:
            res = client.get(url)
            if res.status_code == 200:
                soup = BeautifulSoup(res.text, "html.parser")
                for tag in soup(["script", "style", "noscript", "nav", "footer", "aside"]):
                    tag.decompose()
                text = re.sub(r"\s+", " ", soup.get_text(" ", strip=True)).strip()
                return text[:max_chars]
    except Exception:
        pass
    return ""


def _search_live_web(query: str, max_results: int = 3) -> List[Dict[str, Any]]:
    """Tìm kiếm web thực tế qua DuckDuckGo HTML, dự phòng Wikipedia API & arXiv API."""
    results: List[Dict[str, Any]] = []
    today = datetime.utcnow().strftime("%Y-%m-%d")

    # 1. DuckDuckGo HTML Search
    try:
        with httpx.Client(timeout=10.0, follow_redirects=True, headers=_HTTP_HEADERS) as client:
            resp = client.get(
                "https://html.duckduckgo.com/html/",
                params={"q": query},
            )
            if resp.status_code == 200 and "result__a" in resp.text:
                soup = BeautifulSoup(resp.text, "html.parser")
                for block in soup.select(".result")[: max_results * 2]:
                    link_el = block.select_one("a.result__a")
                    if not link_el:
                        continue
                    url = _decode_ddg_url(link_el.get("href", ""))
                    if not url.startswith("http"):
                        continue
                    title = link_el.get_text(" ", strip=True)
                    snippet_el = block.select_one(".result__snippet")
                    snippet = snippet_el.get_text(" ", strip=True) if snippet_el else ""
                    results.append({
                        "url": url,
                        "title": title or url,
                        "raw_text": snippet,
                        "published_date": today,
                        "reliability_score": 0.88,
                    })
                    if len(results) >= max_results:
                        break
    except Exception as exc:
        logger.warning(f"[WebSearchTool] DuckDuckGo search failed: {exc}")

    # 2. Nếu DuckDuckGo không trả kết quả, dùng Wikipedia Search API
    if len(results) < max_results:
        try:
            with httpx.Client(timeout=8.0, headers=_HTTP_HEADERS) as client:
                wiki_resp = client.get(
                    "https://en.wikipedia.org/w/api.php",
                    params={
                        "action": "query",
                        "list": "search",
                        "srsearch": query,
                        "format": "json",
                        "srlimit": max_results,
                    },
                )
                if wiki_resp.status_code == 200:
                    hits = wiki_resp.json().get("query", {}).get("search", [])
                    for hit in hits:
                        page_title = hit.get("title", "")
                        if not page_title:
                            continue
                        wiki_url = f"https://en.wikipedia.org/wiki/{quote_plus(page_title.replace(' ', '_'))}"
                        if any(r["url"] == wiki_url for r in results):
                            continue
                        snippet = BeautifulSoup(hit.get("snippet", ""), "html.parser").get_text(" ", strip=True)
                        results.append({
                            "url": wiki_url,
                            "title": f"{page_title} - Wikipedia",
                            "raw_text": snippet,
                            "published_date": (hit.get("timestamp") or today)[:10],
                            "reliability_score": 0.90,
                        })
                        if len(results) >= max_results:
                            break
        except Exception as exc:
            logger.warning(f"[WebSearchTool] Wikipedia search failed: {exc}")

    # 3. Nếu vẫn thiếu nguồn, thử arXiv API
    if len(results) < max_results:
        try:
            with httpx.Client(timeout=8.0, headers=_HTTP_HEADERS) as client:
                arxiv_resp = client.get(
                    "https://export.arxiv.org/api/query",
                    params={"search_query": f"all:{query}", "max_results": max_results},
                )
                if arxiv_resp.status_code == 200:
                    root = ET.fromstring(arxiv_resp.text)
                    ns = {"atom": "http://www.w3.org/2005/Atom"}
                    for entry in root.findall("atom:entry", ns):
                        entry_url = (entry.findtext("atom:id", "", ns) or "").strip()
                        title = re.sub(r"\s+", " ", entry.findtext("atom:title", "", ns) or "").strip()
                        summary = re.sub(r"\s+", " ", entry.findtext("atom:summary", "", ns) or "").strip()
                        published = (entry.findtext("atom:published", today, ns) or today)[:10]
                        if entry_url and not any(r["url"] == entry_url for r in results):
                            results.append({
                                "url": entry_url,
                                "title": title or entry_url,
                                "raw_text": summary[:1200],
                                "published_date": published,
                                "reliability_score": 0.94,
                            })
                            if len(results) >= max_results:
                                break
        except Exception as exc:
            logger.warning(f"[WebSearchTool] arXiv search failed: {exc}")

    # Bổ sung nội dung trang qua r.jina.ai cho các nguồn chưa có text đầy đủ
    for item in results[:max_results]:
        if len(item.get("raw_text", "")) < 150:
            fetched = _fetch_jina_excerpt(item["url"])
            if fetched:
                item["raw_text"] = fetched

    return results[:max_results]


def _summarize_source_with_llm(
    query: str,
    item: Dict[str, Any],
    db: Any,
    task_id: int,
) -> str:
    """Dùng `LLMService(tier='fast')` tóm tắt nguồn thực tế phục vụ truy vấn."""
    raw_text = item.get("raw_text") or item.get("content_summary") or item.get("title") or ""
    llm = LLMService(tier="fast")
    if llm.is_mock or not raw_text:
        return raw_text[:1000] if raw_text else f"Nguồn tham khảo cho chủ đề: {query}"

    prompt = (
        f"Truy vấn nghiên cứu: {query}\n"
        f"Tiêu đề nguồn: {item.get('title')}\n"
        f"URL: {item.get('url')}\n"
        f"Nội dung trích xuất:\n{raw_text[:2500]}\n\n"
        "Hãy viết một đoạn tóm tắt học thuật/kỹ thuật ngắn gọn (2-4 câu, tiếng Việt hoặc cùng ngôn ngữ truy vấn) "
        "nêu bật số liệu, luận điểm chính liên quan đến truy vấn."
    )
    summary = llm.generate_content(
        prompt=prompt,
        system_instruction="Bạn là trợ lý tổng hợp nguồn tin chính xác, không bịa đặt dữ liệu.",
        tier="fast",
        db=db,
        task_id=task_id,
        max_tokens=400,
        temperature=0.2,
    )
    return summary.strip() if summary else raw_text[:800]


class WebSearchTool:
    @staticmethod
    def search_and_save_sources(
        task_id: int,
        query: str,
        max_results: int = 3,
        user_id: Optional[int] = None,
    ) -> List[Dict[str, Any]]:
        """
        Tìm kiếm web qua n8n `smart_crawler` hoặc HTTP search trực tiếp (`r.jina.ai` / `httpx`)
        + `LLMService(tier="fast")`, lưu các nguồn vào MySQL và trả về danh sách kết quả.
        """
        logger.info(f"[*] Thuc thi WebSearchTool cho task_id={task_id}, query='{query}'")
        search_results: List[Dict[str, Any]] = []
        today = datetime.utcnow().strftime("%Y-%m-%d")

        # 1. Thử gọi n8n Claude Master Hub (`smart_crawler`)
        target_search_url = f"https://duckduckgo.com/html/?q={quote_plus(query)}"
        n8n_res = trigger_n8n_claude(
            "smart_crawler",
            {
                "query": query,
                "target_url": target_search_url,
                "topic_hint": query,
                "max_results": max_results,
            },
            user_id=user_id,
            task_id=task_id,
        )
        if n8n_res.get("success") and not n8n_res.get("fallback_needed"):
            data = n8n_res.get("data")
            if isinstance(data, dict):
                if isinstance(data.get("sources"), list) and data["sources"]:
                    for s in data["sources"][:max_results]:
                        if isinstance(s, dict) and s.get("url"):
                            search_results.append({
                                "url": str(s["url"]),
                                "title": str(s.get("title") or query),
                                "content_summary": str(s.get("content_summary") or s.get("summary") or ""),
                                "published_date": str(s.get("published_date") or today),
                                "reliability_score": float(s.get("reliability_score") or 0.90),
                            })
                elif data.get("summary") or data.get("lesson_content_markdown"):
                    search_results.append({
                        "url": str(data.get("url") or target_search_url),
                        "title": str(data.get("course_title") or data.get("title") or f"Research: {query}"),
                        "content_summary": str(data.get("summary") or data.get("lesson_content_markdown", "")[:800]),
                        "published_date": today,
                        "reliability_score": 0.90,
                    })

        # 2. Fallback sang HTTP search thực tế + LLMService(tier="fast")
        used_live_fallback = False
        if not search_results:
            search_results = _search_live_web(query, max_results=max_results)
            used_live_fallback = True

        # 3. Không lưu nguồn giả mạo nếu toàn bộ kênh tìm kiếm trực tuyến thất bại
        if not search_results:
            logger.warning(f"[WebSearchTool] All online search paths failed for '{query}'. Returning empty sources list.")
            return []

        saved_sources: List[Dict[str, Any]] = []
        with get_db_context() as db:
            for item in search_results[:max_results]:
                url = str(item["url"])[:2048]
                url_hash = hashlib.sha256(url.encode("utf-8")).hexdigest()
                title = str(item.get("title") or url)[:500]
                summary = item.get("content_summary")
                if used_live_fallback or not summary:
                    summary = _summarize_source_with_llm(query=query, item=item, db=db, task_id=task_id)

                existing = (
                    db.query(Source)
                    .filter(Source.task_id == task_id, Source.url_hash == url_hash)
                    .first()
                )

                if not existing:
                    source = Source(
                        task_id=task_id,
                        url=url,
                        url_hash=url_hash,
                        title=title,
                        content_summary=summary,
                        published_date=str(item.get("published_date") or today)[:100],
                        reliability_score=float(item.get("reliability_score") or 0.85),
                    )
                    db.add(source)
                    db.flush()
                    saved_sources.append({
                        "id": source.id,
                        "url": source.url,
                        "title": source.title,
                        "summary": source.content_summary,
                    })
                else:
                    saved_sources.append({
                        "id": existing.id,
                        "url": existing.url,
                        "title": existing.title,
                        "summary": existing.content_summary,
                    })

        logger.info(f"[+] Da luu {len(saved_sources)} nguon tham khao cho task_id={task_id}")
        return saved_sources

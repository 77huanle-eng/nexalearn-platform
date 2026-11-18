"""
Summarizer Service: Tóm tắt bài giảng và trích xuất ý chính, flashcards, mindmap.
Ưu tiên điều phối qua n8n Claude Master Hub (`lesson_factory`), fallback
sang `LLMService(tier="fast")` (Anthropic Claude Haiku) khi n8n offline,
và raise RuntimeError nếu không thể tạo tóm tắt hợp lệ từ AI.
"""
import json
import logging
import re
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.models.course import Lesson
from app.services.llm_service import LLMService
from app.services.n8n_ai_bridge import trigger_n8n_claude

logger = logging.getLogger(__name__)

_META_PATTERN = re.compile(
    r"\n*<!--\s*AI_LESSON_METADATA_START\s*-->.*?<!--\s*AI_LESSON_METADATA_END\s*-->",
    re.DOTALL,
)


def strip_lesson_metadata(text: str) -> str:
    """Loại bỏ khối metadata JSON ẩn khỏi nội dung bài học trước khi đưa vào LLM/TTS."""
    if not text:
        return ""
    return _META_PATTERN.sub("", text).strip()


def extract_cached_lesson_metadata(
    raw_text: Optional[str],
    expected_lang: Optional[str] = None,
) -> Optional[Dict[str, Any]]:
    """Đọc metadata AI đã cache trong Lesson.content, bỏ qua bản ghi `source == 'fallback'`."""
    if not raw_text:
        return None
    match = re.search(
        r"<!--\s*AI_LESSON_METADATA_START\s*-->\s*(.*?)\s*<!--\s*AI_LESSON_METADATA_END\s*-->",
        raw_text,
        re.DOTALL,
    )
    if not match:
        return None
    try:
        meta = json.loads(match.group(1).strip())
    except Exception:
        return None
    if not isinstance(meta, dict):
        return None
    if meta.get("source") in (None, "", "fallback"):
        return None
    if expected_lang and meta.get("language") and meta.get("language") != expected_lang:
        return None
    return meta


def _parse_json_object(raw_text: str) -> Optional[Dict[str, Any]]:
    """Trích xuất JSON object sạch từ phản hồi văn bản của LLM."""
    if not raw_text:
        return None
    cleaned = raw_text.strip()
    if "```json" in cleaned:
        cleaned = cleaned.split("```json", 1)[1].split("```", 1)[0].strip()
    elif "```" in cleaned:
        cleaned = cleaned.split("```", 1)[1].split("```", 1)[0].strip()

    try:
        parsed = json.loads(cleaned)
        return parsed if isinstance(parsed, dict) else None
    except Exception:
        match = re.search(r"\{.*\}", cleaned, re.DOTALL)
        if match:
            try:
                parsed = json.loads(match.group(0))
                return parsed if isinstance(parsed, dict) else None
            except Exception:
                return None
    return None


def _nodes_to_mindmap(nodes: Any, root_title: str) -> Dict[str, Any]:
    """Chuẩn hóa danh sách `mindmap_nodes` thành cây `mindmap` {name, children}."""
    if isinstance(nodes, dict) and "name" in nodes:
        return nodes
    if not isinstance(nodes, list):
        return {"name": root_title, "children": []}

    def _convert(node: Any) -> Dict[str, Any]:
        if isinstance(node, str):
            return {"name": node}
        if isinstance(node, dict):
            label = node.get("name") or node.get("label") or node.get("title") or "Khái niệm"
            raw_children = node.get("children") or []
            out: Dict[str, Any] = {"name": str(label)}
            if isinstance(raw_children, list) and raw_children:
                out["children"] = [_convert(c) for c in raw_children]
            return out
        return {"name": str(node)}

    return {
        "name": root_title,
        "children": [_convert(n) for n in nodes],
    }


def _persist_lesson_metadata(
    db: Optional[Session],
    lesson_id: Optional[int],
    metadata_payload: Dict[str, Any],
) -> None:
    """Lưu metadata summary/flashcards/mindmap vào `Lesson.content` (không bao giờ ghi bản fallback)."""
    if db is None or not lesson_id or metadata_payload.get("source") == "fallback":
        return
    try:
        lesson = db.query(Lesson).filter(Lesson.id == lesson_id).first()
        if not lesson:
            return
        base_content = strip_lesson_metadata(lesson.content or "")
        if not base_content and metadata_payload.get("summary"):
            base_content = str(metadata_payload["summary"])
        encoded = json.dumps(metadata_payload, ensure_ascii=False)
        separator = "\n\n" if base_content else ""
        lesson.content = (
            f"{base_content}{separator}"
            f"<!-- AI_LESSON_METADATA_START -->\n{encoded}\n<!-- AI_LESSON_METADATA_END -->"
        )
        db.commit()
    except Exception as exc:
        logger.warning(f"[SummarizerService] Khong the luu metadata vao Lesson #{lesson_id}: {exc}")
        try:
            db.rollback()
        except Exception:
            pass


class SummarizerService:
    @staticmethod
    def summarize_lesson(
        transcript: str,
        target_lang: str = "vi",
        lesson_id: Optional[int] = None,
        title: Optional[str] = None,
        user_id: Optional[int] = None,
        db: Optional[Session] = None,
    ) -> Dict[str, Any]:
        """Tóm tắt nội dung bài giảng và trích xuất ý chính, flashcards, mindmap qua n8n/Claude."""
        clean_text = strip_lesson_metadata(transcript)
        lesson_title = (title or "").strip() or (f"Bài học #{lesson_id}" if lesson_id else "Bài học")
        lang = "en" if str(target_lang or "vi").lower().startswith("en") else "vi"
        logger.info(f"[*] Tom tat bai giang '{lesson_title}' (do dai: {len(clean_text)} ky tu, lang={lang})...")

        # 0. Kiểm tra metadata AI đã cache (chỉ dùng lại khi source != 'fallback')
        cached = extract_cached_lesson_metadata(transcript, expected_lang=lang)
        if cached is None and lesson_id and db is not None:
            try:
                lesson_row = db.query(Lesson).filter(Lesson.id == lesson_id).first()
                if lesson_row and lesson_row.content:
                    cached = extract_cached_lesson_metadata(lesson_row.content, expected_lang=lang)
            except Exception as cache_exc:
                logger.debug(f"[SummarizerService] Loi doc cache Lesson #{lesson_id}: {cache_exc}")

        if cached and cached.get("summary"):
            cached_points = [str(p).strip() for p in (cached.get("key_points") or []) if str(p).strip()]
            cached_cards = cached.get("flashcards") if isinstance(cached.get("flashcards"), list) else []
            cached_mindmap = _nodes_to_mindmap(cached.get("mindmap"), lesson_title)
            return {
                "summary": str(cached.get("summary") or "").strip(),
                "key_points": cached_points,
                "key_takeaways": cached_points,
                "flashcards": cached_cards,
                "mindmap": cached_mindmap,
                "word_count": len(clean_text.split()),
                "language": lang,
                "source": str(cached.get("source") or "cache"),
                "cached": True,
                "degraded": False,
            }

        package: Optional[Dict[str, Any]] = None
        source = ""

        # 1. Gọi n8n Claude Master Hub (`lesson_factory`)
        n8n_res = trigger_n8n_claude(
            "lesson_factory",
            {
                "lesson_id": lesson_id,
                "title": lesson_title,
                "content": clean_text[:8000],
                "target_lang": lang,
            },
            user_id=user_id,
            db=db,
        )
        if n8n_res.get("success") and not n8n_res.get("fallback_needed"):
            data = n8n_res.get("data")
            if isinstance(data, dict) and data.get("summary"):
                package = data
                source = "n8n"

        # 2. Fallback sang LLMService(tier="fast") khi n8n offline
        if package is None:
            llm = LLMService(tier="fast")
            lang_label = "English" if lang == "en" else "Vietnamese (Tiếng Việt)"
            prompt = (
                f"Phân tích bài học sau và trả về DUY NHẤT một JSON object hợp lệ bằng ngôn ngữ {lang_label}:\n"
                f"Tiêu đề bài học: {lesson_title}\n"
                f"Nội dung / Transcript:\n{clean_text[:7000]}\n\n"
                "Cấu trúc JSON bắt buộc:\n"
                "{\n"
                '  "summary": "<Đoạn tóm tắt súc tích 3-5 câu nêu bật kiến thức cốt lõi>",\n'
                '  "key_points": ["<Ý chính 1>", "<Ý chính 2>", "<Ý chính 3>", "<Ý chính 4>"],\n'
                '  "flashcards": [\n'
                '    {"id": 1, "front": "<Câu hỏi/Khái niệm>", "back": "<Giải thích súc tích>", "difficulty": "easy"}\n'
                "  ],\n"
                '  "mindmap": {\n'
                f'    "name": "{lesson_title}",\n'
                '    "children": [{"name": "<Nhánh 1>", "children": [{"name": "<Ý con>"}]}]\n'
                "  }\n"
                "}"
            )
            raw_reply = llm.generate_content(
                prompt=prompt,
                system_instruction="You are NexaLearn Lesson Factory AI. Return ONLY valid JSON without markdown wrappers.",
                tier="fast",
                db=db,
                max_tokens=2048,
                temperature=0.2,
            )
            parsed = _parse_json_object(raw_reply)
            if parsed and parsed.get("summary"):
                package = parsed
                source = "anthropic"

        if package is None:
            raise RuntimeError(
                f"Không thể tóm tắt bài giảng '{lesson_title}': AI không trả về JSON summary hợp lệ."
            )

        summary_text = str(package.get("summary") or "").strip()
        raw_points = package.get("key_points") or package.get("key_takeaways") or []
        key_points: List[str] = [str(p).strip() for p in raw_points if str(p).strip()]
        if not key_points and summary_text:
            key_points = [s.strip() for s in re.split(r"(?<=[.!?])\s+", summary_text) if s.strip()][:3]

        flashcards = package.get("flashcards") if isinstance(package.get("flashcards"), list) else []
        mindmap_raw = package.get("mindmap") or package.get("mindmap_nodes")
        mindmap = _nodes_to_mindmap(mindmap_raw, lesson_title)

        result = {
            "summary": summary_text,
            "key_points": key_points,
            "key_takeaways": key_points,
            "flashcards": flashcards,
            "mindmap": mindmap,
            "word_count": len(clean_text.split()),
            "language": lang,
            "source": source,
            "cached": False,
            "degraded": source == "fallback",
        }

        if lesson_id and db is not None and source != "fallback":
            _persist_lesson_metadata(
                db=db,
                lesson_id=lesson_id,
                metadata_payload={
                    "summary": summary_text,
                    "key_points": key_points,
                    "flashcards": flashcards,
                    "mindmap": mindmap,
                    "language": lang,
                    "source": source,
                },
            )

        return result

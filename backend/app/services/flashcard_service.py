"""
Flashcard & Mindmap Service: Tự động sinh flashcards và cây mindmap dạng JSON từ bài học.
Điều phối qua n8n Claude Master Hub (`lesson_factory`), fallback sang `LLMService(tier="fast")`,
và lưu metadata vào MySQL khi có `lesson_id` & `db`.
"""
import logging
from typing import Any, Dict, List, Optional

from sqlalchemy.orm import Session

from app.models.course import Lesson
from app.services.llm_service import LLMService
from app.services.n8n_ai_bridge import trigger_n8n_claude
from app.services.summarizer_service import (
    _nodes_to_mindmap,
    _parse_json_object,
    _persist_lesson_metadata,
    extract_cached_lesson_metadata,
    strip_lesson_metadata,
)

logger = logging.getLogger(__name__)


class FlashcardService:
    @staticmethod
    def generate_cards_and_mindmap(
        lesson_title: str = "",
        content: str = "",
        lesson_id: Optional[int] = None,
        user_id: Optional[int] = None,
        db: Optional[Session] = None,
        target_lang: str = "vi",
    ) -> Dict[str, Any]:
        """Tự động sinh flashcards và cây mindmap dạng JSON từ bài học qua n8n/Claude."""
        # Hỗ trợ trường hợp caller cũ truyền 1 đối số vị trí là nội dung
        if not content and lesson_title:
            if len(lesson_title) > 120 or "\n" in lesson_title:
                content = lesson_title
                lesson_title = f"Bài học #{lesson_id}" if lesson_id else "Bài học chuyên đề"

        clean_content = strip_lesson_metadata(content)
        title = (lesson_title or "").strip() or (f"Bài học #{lesson_id}" if lesson_id else "Bài học")
        lang = "en" if str(target_lang or "vi").lower().startswith("en") else "vi"

        # 0. Kiểm tra metadata AI đã cache (chỉ dùng lại khi source != 'fallback')
        cached = extract_cached_lesson_metadata(content, expected_lang=lang)
        if cached is None and lesson_id and db is not None:
            try:
                lesson_row = db.query(Lesson).filter(Lesson.id == lesson_id).first()
                if lesson_row and lesson_row.content:
                    cached = extract_cached_lesson_metadata(lesson_row.content, expected_lang=lang)
            except Exception as cache_exc:
                logger.debug(f"[FlashcardService] Loi doc cache Lesson #{lesson_id}: {cache_exc}")

        if cached and isinstance(cached.get("flashcards"), list) and len(cached["flashcards"]) > 0:
            cached_cards = []
            for idx, card in enumerate(cached["flashcards"], start=1):
                if isinstance(card, dict) and (card.get("front") or card.get("question")):
                    cached_cards.append({
                        "id": card.get("id", idx),
                        "front": str(card.get("front") or card.get("question")),
                        "back": str(card.get("back") or card.get("answer") or ""),
                        "difficulty": str(card.get("difficulty") or "medium"),
                    })
            if cached_cards:
                cached_mindmap = _nodes_to_mindmap(cached.get("mindmap"), title)
                return {
                    "lesson_title": title,
                    "total_cards": len(cached_cards),
                    "flashcards": cached_cards,
                    "cards": cached_cards,
                    "mindmap": cached_mindmap,
                    "mindmap_nodes": cached_mindmap.get("children", []),
                    "summary": str(cached.get("summary") or ""),
                    "key_points": cached.get("key_points") or [],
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
                "title": title,
                "content": clean_content[:8000],
                "target_lang": lang,
            },
            user_id=user_id,
            db=db,
        )
        if n8n_res.get("success") and not n8n_res.get("fallback_needed"):
            data = n8n_res.get("data")
            if isinstance(data, dict) and (data.get("flashcards") or data.get("mindmap_nodes") or data.get("mindmap")):
                package = data
                source = "n8n"

        # 2. Fallback sang LLMService(tier="fast")
        if package is None:
            llm = LLMService(tier="fast")
            lang_label = "English" if lang == "en" else "Vietnamese (Tiếng Việt)"
            prompt = (
                f"Từ nội dung bài học dưới đây, hãy tạo bộ Flashcards (4-6 thẻ) và Mindmap phân cấp bằng {lang_label}.\n"
                f"Tiêu đề bài học: {title}\n"
                f"Nội dung:\n{clean_content[:7000]}\n\n"
                "Trả về DUY NHẤT JSON hợp lệ:\n"
                "{\n"
                '  "summary": "<Tóm tắt 2-3 câu>",\n'
                '  "key_points": ["<Ý chính 1>", "<Ý chính 2>", "<Ý chính 3>"],\n'
                '  "flashcards": [\n'
                '    {"id": 1, "front": "<Thuật ngữ / Câu hỏi>", "back": "<Định nghĩa / Trả lời chi tiết>", "difficulty": "easy"}\n'
                "  ],\n"
                '  "mindmap": {\n'
                f'    "name": "{title}",\n'
                '    "children": [{"name": "<Nhánh 1>", "children": [{"name": "<Ý chi tiết>"}]}]\n'
                "  }\n"
                "}"
            )
            raw_reply = llm.generate_content(
                prompt=prompt,
                system_instruction="You are NexaLearn Lesson Factory AI. Return ONLY valid JSON without extra prose.",
                tier="fast",
                db=db,
                max_tokens=2048,
                temperature=0.2,
            )
            parsed = _parse_json_object(raw_reply)
            if parsed and (parsed.get("flashcards") or parsed.get("mindmap") or parsed.get("mindmap_nodes")):
                package = parsed
                source = "anthropic"

        if package is None:
            raise RuntimeError(
                f"Không thể tạo flashcards cho '{title}': AI không trả về dữ liệu JSON hợp lệ."
            )

        raw_cards = package.get("flashcards") if isinstance(package.get("flashcards"), list) else []
        normalized_cards: List[Dict[str, Any]] = []
        for idx, card in enumerate(raw_cards, start=1):
            if isinstance(card, dict) and (card.get("front") or card.get("question")):
                normalized_cards.append({
                    "id": card.get("id", idx),
                    "front": str(card.get("front") or card.get("question")),
                    "back": str(card.get("back") or card.get("answer") or ""),
                    "difficulty": str(card.get("difficulty") or "medium"),
                })

        if not normalized_cards:
            raise RuntimeError(
                f"Không thể tạo flashcards cho '{title}': AI trả về danh sách thẻ trống."
            )

        mindmap_raw = package.get("mindmap") or package.get("mindmap_nodes")
        mindmap = _nodes_to_mindmap(mindmap_raw, title)
        mindmap_nodes = package.get("mindmap_nodes") if isinstance(package.get("mindmap_nodes"), list) else mindmap.get("children", [])

        if lesson_id and db is not None and source != "fallback":
            _persist_lesson_metadata(
                db=db,
                lesson_id=lesson_id,
                metadata_payload={
                    "summary": str(package.get("summary") or ""),
                    "key_points": package.get("key_points") or [],
                    "flashcards": normalized_cards,
                    "mindmap": mindmap,
                    "language": lang,
                    "source": source,
                },
            )

        return {
            "lesson_title": title,
            "total_cards": len(normalized_cards),
            "flashcards": normalized_cards,
            "cards": normalized_cards,
            "mindmap": mindmap,
            "mindmap_nodes": mindmap_nodes,
            "summary": package.get("summary", ""),
            "key_points": package.get("key_points", []),
            "source": source,
            "cached": False,
            "degraded": source == "fallback",
        }

    # Alias tương thích với các caller gọi tên generate_flashcards_and_mindmap
    @staticmethod
    def generate_flashcards_and_mindmap(
        content: str = "",
        lesson_title: str = "",
        lesson_id: Optional[int] = None,
        user_id: Optional[int] = None,
        db: Optional[Session] = None,
        target_lang: str = "vi",
    ) -> Dict[str, Any]:
        return FlashcardService.generate_cards_and_mindmap(
            lesson_title=lesson_title,
            content=content,
            lesson_id=lesson_id,
            user_id=user_id,
            db=db,
            target_lang=target_lang,
        )

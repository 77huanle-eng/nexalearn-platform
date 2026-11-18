"""
Dịch vụ dịch thuật đa ngôn ngữ thông minh (Translation Service):
- Ưu tiên dịch ngữ cảnh học thuật/kỹ thuật qua `LLMService(tier="fast")` (Claude Haiku), fallback sạch sang Google Translate.
- Hỗ trợ dịch phụ đề và tóm tắt bài giảng sang Tiếng Việt / Tiếng Anh chuẩn xác.
- Bounded LRU cache (OrderedDict, tối đa 2048 mục) giúp tăng tốc mà không rò rỉ bộ nhớ.
"""
from collections import OrderedDict
from concurrent.futures import ThreadPoolExecutor
import logging
import re
import threading
from typing import Any, Dict, List, Optional, Tuple

import requests

from app.services.llm_service import LLMService

logger = logging.getLogger(__name__)

# Bounded LRU Cache bộ nhớ dịch thuật trong phiên làm việc
MAX_CACHE_ENTRIES = 2048
_TRANSLATION_CACHE: "OrderedDict[str, str]" = OrderedDict()
_CACHE_LOCK = threading.Lock()
_VI_CHARS = set("àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ")


def _cache_get(key: str) -> Optional[str]:
    with _CACHE_LOCK:
        val = _TRANSLATION_CACHE.get(key)
        if val is not None:
            _TRANSLATION_CACHE.move_to_end(key)
        return val


def _cache_set(key: str, value: str) -> None:
    if not value:
        return
    with _CACHE_LOCK:
        if key in _TRANSLATION_CACHE:
            _TRANSLATION_CACHE.move_to_end(key)
        _TRANSLATION_CACHE[key] = value
        while len(_TRANSLATION_CACHE) > MAX_CACHE_ENTRIES:
            _TRANSLATION_CACHE.popitem(last=False)


class TranslationService:
    @classmethod
    def _translate_with_llm(cls, text: str, target_lang: str, source_lang: str) -> Tuple[str, Optional[str]]:
        """Dịch văn bản bằng LLMService(tier='fast'), giữ chuẩn thuật ngữ CNTT/học thuật."""
        llm = LLMService(tier="fast")
        if llm.is_mock:
            return "", "LLM_MOCK_MODE"
        tgt_label = "English" if str(target_lang).lower().startswith("en") else "Vietnamese (Tiếng Việt tự nhiên, giữ nguyên thuật ngữ kỹ thuật phổ biến trong ngoặc nếu cần)"
        src_hint = "auto-detect" if source_lang == "auto" else source_lang
        prompt = (
            f"Translate the following text from {src_hint} to {tgt_label}.\n"
            "Rules:\n"
            "- Output ONLY the translated text without quotes, notes, or markdown commentary.\n"
            "- Preserve technical terms, URLs, and code identifiers accurately.\n\n"
            f"Text:\n{text}"
        )
        try:
            reply = llm.generate_content(
                prompt=prompt,
                system_instruction="You are a precise academic & technical translator. Return ONLY the translated text.",
                tier="fast",
                temperature=0.1,
                max_tokens=min(8192, max(1024, len(text) * 2)),
            )
            cleaned = (reply or "").strip()
            if cleaned:
                return cleaned, None
            return "", "LLM_EMPTY_RESPONSE"
        except Exception as exc:
            logger.warning(f"[-] LLM translation error: {exc}")
            return "", str(exc)

    @classmethod
    def _fetch_google_translate(cls, text: str, target_lang: str, source_lang: str) -> str:
        """Gọi Google Translate API (fallback) cho một đoạn văn bản <= 1800 ký tự."""
        url = "https://translate.googleapis.com/translate_a/single"
        params = {
            "client": "gtx",
            "sl": source_lang,
            "tl": target_lang,
            "dt": "t",
            "q": text,
        }
        res = requests.get(url, params=params, timeout=8)
        if res.status_code == 200:
            data = res.json()
            if isinstance(data, list) and data and isinstance(data[0], list):
                translated = "".join(part[0] for part in data[0] if part and part[0])
                if translated:
                    return translated.strip()
        return ""

    @classmethod
    def _split_chunks(cls, clean_text: str, max_len: int = 1800) -> List[str]:
        chunks: List[str] = []
        remaining = clean_text
        while len(remaining) > max_len:
            split_idx = remaining.rfind(". ", 0, max_len)
            if split_idx < max_len // 4:
                split_idx = remaining.rfind(" ", 0, max_len)
            if split_idx <= 0:
                split_idx = max_len
            else:
                split_idx += 1
            chunks.append(remaining[:split_idx].strip())
            remaining = remaining[split_idx:].strip()
        if remaining:
            chunks.append(remaining)
        return chunks

    @classmethod
    def translate_text_with_meta(
        cls,
        text: str,
        target_lang: str = "vi",
        source_lang: str = "auto",
    ) -> Dict[str, Any]:
        """Dịch văn bản kèm metadata trạng thái (`provider`, `degraded`, `error`)."""
        if not text or not text.strip():
            return {"text": "", "provider": "noop", "degraded": False, "error": None}

        clean_text = re.sub(r"\s+", " ", text).strip()
        cache_key = f"{source_lang}_{target_lang}_{clean_text}"
        cached_val = _cache_get(cache_key)
        if cached_val is not None:
            return {"text": cached_val, "provider": "cache", "degraded": False, "error": None}

        # Nếu đoạn text đã thực sự thuần ngôn ngữ đích thì không cần gọi API
        if target_lang == "vi" and cls._is_mostly_vietnamese(clean_text):
            _cache_set(cache_key, clean_text)
            return {"text": clean_text, "provider": "passthrough", "degraded": False, "error": None}

        if target_lang == "en" and cls._is_mostly_english(clean_text):
            _cache_set(cache_key, clean_text)
            return {"text": clean_text, "provider": "passthrough", "degraded": False, "error": None}

        errors: List[str] = []

        # 1. Ưu tiên LLMService(tier="fast") với chunk lớn (6000 ký tự) để tránh gọi nhiều lần
        llm_parts: List[str] = []
        llm_chunks = cls._split_chunks(clean_text, max_len=6000)
        llm_failed = False
        for chunk in llm_chunks:
            part, err = cls._translate_with_llm(chunk, target_lang, source_lang)
            if err or not part:
                llm_failed = True
                if err:
                    errors.append(f"llm:{err}")
                break
            llm_parts.append(part)

        if not llm_failed and llm_parts:
            translated = " ".join(llm_parts).strip()
            _cache_set(cache_key, translated)
            return {"text": translated, "provider": "anthropic_fast", "degraded": False, "error": None}

        # 2. Fallback sang Google Translate nếu LLM mock hoặc lỗi
        try:
            g_chunks = cls._split_chunks(clean_text, max_len=1800)
            translated_parts: List[str] = []
            had_missing_part = False
            for chunk in g_chunks:
                part = cls._fetch_google_translate(chunk, target_lang, source_lang)
                if not part:
                    had_missing_part = True
                    errors.append("google_translate:empty_response")
                    break
                translated_parts.append(part)

            if not had_missing_part and translated_parts:
                translated = " ".join(translated_parts).strip()
                _cache_set(cache_key, translated)
                return {
                    "text": translated,
                    "provider": "google_translate_fallback",
                    "degraded": False,
                    "error": None,
                }
        except Exception as e:
            logger.warning(f"[-] Loi goi dich thuat fallback API: {e}")
            errors.append(f"google_translate:{e}")

        # Không lưu bản chưa dịch thất bại vào cache!
        err_summary = "; ".join(errors) or "TRANSLATION_UNAVAILABLE"
        logger.error(f"[-] Dich thuat that bai ({target_lang}): {err_summary}")
        return {
            "text": clean_text,
            "provider": "error_fallback",
            "degraded": True,
            "error": err_summary,
        }

    @classmethod
    def translate_text(cls, text: str, target_lang: str = "vi", source_lang: str = "auto") -> str:
        """Dịch một đoạn văn bản ngắn hoặc vừa sang ngôn ngữ đích."""
        return cls.translate_text_with_meta(text, target_lang=target_lang, source_lang=source_lang)["text"]

    @classmethod
    def translate_subtitles(cls, segments: List[Dict]) -> List[Dict]:
        """
        Dịch toàn bộ danh sách phụ đề sang tiếng Việt song ngữ:
        Mỗi segment sẽ có:
        - text: Văn bản gốc
        - text_en: Văn bản tiếng Anh
        - text_vi: Bản dịch tiếng Việt chuẩn xác
        - translation_degraded / translation_error nếu gặp lỗi API
        """
        if not segments:
            return []

        def _process_segment(seg: Dict) -> Dict:
            orig = (seg.get("text") or "").strip()
            new_seg = dict(seg)

            if seg.get("text_vi") and seg.get("text_en"):
                return new_seg

            err: Optional[str] = None
            degraded = False
            if cls._is_mostly_vietnamese(orig):
                trans_vi = seg.get("text_vi") or orig
                if seg.get("text_en"):
                    trans_en = seg["text_en"]
                else:
                    res = cls.translate_text_with_meta(orig, target_lang="en")
                    trans_en = res["text"]
                    degraded = bool(res.get("degraded"))
                    err = res.get("error")
            else:
                trans_en = seg.get("text_en") or orig
                if seg.get("text_vi"):
                    trans_vi = seg["text_vi"]
                else:
                    res = cls.translate_text_with_meta(orig, target_lang="vi")
                    trans_vi = res["text"]
                    degraded = bool(res.get("degraded"))
                    err = res.get("error")

            new_seg["text_en"] = trans_en
            new_seg["text_vi"] = trans_vi
            if degraded:
                new_seg["translation_degraded"] = True
                if err:
                    new_seg["translation_error"] = err
            return new_seg

        if len(segments) <= 1:
            return [_process_segment(seg) for seg in segments]

        with ThreadPoolExecutor(max_workers=min(6, len(segments))) as executor:
            return list(executor.map(_process_segment, segments))

    @classmethod
    def _is_mostly_vietnamese(cls, text: str) -> bool:
        """Kiểm tra tỷ lệ từ mang dấu tiếng Việt (ngưỡng >= 0.75) để không bỏ sót câu pha trộn Anh-Việt."""
        words = [w for w in re.split(r"\s+", text.strip()) if any(ch.isalpha() for ch in w)]
        if not words:
            return False
        vi_word_count = sum(1 for w in words if any(c in _VI_CHARS for c in w.lower()))
        return (vi_word_count / len(words)) >= 0.75

    @classmethod
    def _is_mostly_english(cls, text: str) -> bool:
        """Kiểm tra văn bản tiếng Anh (chấp nhận dấu câu Unicode như ’, —, “” mà không chứa dấu tiếng Việt)."""
        lowered = (text or "").lower()
        if any(c in _VI_CHARS for c in lowered):
            return False
        alpha_chars = [c for c in lowered if c.isalpha()]
        if not alpha_chars:
            return all(ord(c) < 128 for c in (text or ""))
        ascii_alpha = sum(1 for c in alpha_chars if "a" <= c <= "z")
        return (ascii_alpha / len(alpha_chars)) >= 0.85


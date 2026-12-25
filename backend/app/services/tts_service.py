import asyncio
import concurrent.futures
import hashlib
import logging
import os
import re
import tempfile
from typing import Any, Dict, List, Optional

try:
    from gtts import gTTS
except ImportError:
    gTTS = None

from app.services.summarizer_service import strip_lesson_metadata
from app.services.translation_service import TranslationService

logger = logging.getLogger(__name__)

# Base storage path inside backend/storage/audios
BASE_DIR = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
AUDIO_DIR = os.path.join(BASE_DIR, "storage", "audios")
os.makedirs(AUDIO_DIR, exist_ok=True)

EDGE_TTS_VOICES = {
    "vi": "vi-VN-HoaiMyNeural",
    "en": "en-US-AriaNeural",
}

MAX_CHUNK_CHARS = 2400
MAX_SCRIPT_CHARS = 4500


def _split_tts_chunks(text: str, max_chars: int = MAX_CHUNK_CHARS) -> List[str]:
    """Chia kịch bản dài thành các đoạn tại ranh giới câu/từ để tổng hợp & ghép MP3 không bị cắt xén."""
    cleaned = re.sub(r"\s+", " ", text or "").strip()
    if not cleaned:
        return []
    if len(cleaned) <= max_chars:
        return [cleaned]

    chunks: List[str] = []
    remaining = cleaned
    while len(remaining) > max_chars:
        split_idx = -1
        for sep in (". ", "! ", "? ", "; ", "\n"):
            pos = remaining.rfind(sep, 0, max_chars)
            if pos > split_idx:
                split_idx = pos
        if split_idx < int(max_chars * 0.35):
            split_idx = remaining.rfind(", ", 0, max_chars)
        if split_idx < int(max_chars * 0.25):
            split_idx = remaining.rfind(" ", 0, max_chars)
        if split_idx <= 0:
            split_idx = max_chars
        else:
            split_idx += 1
        part = remaining[:split_idx].strip()
        if part:
            chunks.append(part)
        remaining = remaining[split_idx:].strip()

    if remaining:
        chunks.append(remaining)
    return chunks


def _strip_id3_tags(mp3_bytes: bytes, keep_v2: bool) -> bytes:
    """Loại bỏ ID3v2 header (đối với chunk >= 2) và ID3v1 footer để ghép nối frame MP3 liền mạch."""
    data = mp3_bytes
    if not keep_v2 and len(data) >= 10 and data[:3] == b"ID3":
        size = (
            ((data[6] & 0x7F) << 21)
            | ((data[7] & 0x7F) << 14)
            | ((data[8] & 0x7F) << 7)
            | (data[9] & 0x7F)
        )
        offset = 10 + size
        if offset < len(data):
            data = data[offset:]
    if len(data) >= 128 and data[-128:-125] == b"TAG":
        data = data[:-128]
    return data


def _stitch_mp3_files(part_paths: List[str], output_path: str) -> None:
    """Ghép nhiều file MP3 đoạn ngắn thành một file MP3 hoàn chỉnh."""
    tmp_out = f"{output_path}.tmp"
    with open(tmp_out, "wb") as out_f:
        for idx, part_path in enumerate(part_paths):
            with open(part_path, "rb") as in_f:
                raw = in_f.read()
            cleaned = _strip_id3_tags(raw, keep_v2=(idx == 0))
            if cleaned:
                out_f.write(cleaned)
    os.replace(tmp_out, output_path)


def _build_podcast_script(
    lesson_id: int,
    text_content: str,
    title: Optional[str],
    target_lang: str,
) -> str:
    """Xây dựng kịch bản Podcast đầy đủ nội dung (không cắt xén ở 700 ký tự)."""
    raw_title = (title or "").strip() or (
        f"Lesson {lesson_id}" if target_lang == "en" else f"Bài học số {lesson_id}"
    )
    cleaned_body = re.sub(r"\s+", " ", strip_lesson_metadata(text_content or "")).strip()
    if len(cleaned_body) > MAX_SCRIPT_CHARS:
        # Cắt an toàn ở ranh giới câu khi bài quá dài để giữ thời gian phản hồi podcast ổn định
        cut = cleaned_body.rfind(". ", 0, MAX_SCRIPT_CHARS)
        cleaned_body = cleaned_body[: (cut + 1 if cut > 0 else MAX_SCRIPT_CHARS)].strip()

    if target_lang == "en":
        en_title = TranslationService.translate_text(raw_title, target_lang="en")
        en_content = (
            TranslationService.translate_text(cleaned_body, target_lang="en")
            if cleaned_body
            else f"In this lesson, we explore the core concepts and practical applications of {en_title}."
        )
        return f"Welcome to the AI audio summary for {en_title}. {en_content}".strip()

    vi_title = TranslationService.translate_text(raw_title, target_lang="vi")
    vi_content = (
        TranslationService.translate_text(cleaned_body, target_lang="vi")
        if cleaned_body
        else f"Trong bài học này, chúng ta cùng tìm hiểu các khái niệm cốt lõi và ứng dụng thực tiễn của {vi_title}."
    )
    intro_prefix = (
        f"Chào mừng các bạn đến với bản tóm tắt âm thanh {vi_title}."
        if vi_title.lower().startswith("bài")
        else f"Chào mừng các bạn đến với bản tóm tắt âm thanh bài học {vi_title}."
    )
    return f"{intro_prefix} {vi_content}".strip()


def _synthesize_with_edge_tts(text: str, voice: str, output_path: str) -> None:
    """Chạy `edge_tts.Communicate` an toàn trong cả ngữ cảnh sync lẫn async event loop."""
    import edge_tts

    async def _run_save() -> None:
        communicate = edge_tts.Communicate(text=text, voice=voice)
        await communicate.save(output_path)

    try:
        asyncio.get_running_loop()
        has_running_loop = True
    except RuntimeError:
        has_running_loop = False

    if has_running_loop:
        with concurrent.futures.ThreadPoolExecutor(max_workers=1) as pool:
            pool.submit(lambda: asyncio.run(_run_save())).result(timeout=45)
    else:
        asyncio.run(_run_save())


def _synthesize_chunks(
    chunks: List[str],
    output_path: str,
    synth_fn,
) -> None:
    """Tổng hợp danh sách chunk và ghép lại thành file MP3 đích một cách atomic."""
    if not chunks:
        raise ValueError("Empty script chunks for TTS")
    out_dir = os.path.dirname(os.path.abspath(output_path))
    os.makedirs(out_dir, exist_ok=True)
    if len(chunks) == 1:
        fd, tmp_path = tempfile.mkstemp(prefix=".tts_", suffix=".mp3", dir=out_dir)
        os.close(fd)
        try:
            synth_fn(chunks[0], tmp_path)
            if not os.path.exists(tmp_path) or os.path.getsize(tmp_path) <= 1024:
                raise RuntimeError("TTS generated empty or invalid audio file")
            os.replace(tmp_path, output_path)
        except Exception:
            if os.path.exists(tmp_path):
                try:
                    os.remove(tmp_path)
                except OSError:
                    pass
            raise
        return

    with tempfile.TemporaryDirectory(prefix="tts_chunks_", dir=out_dir) as tmp_dir:
        part_paths: List[str] = []
        for idx, chunk in enumerate(chunks):
            part_file = os.path.join(tmp_dir, f"part_{idx:03d}.mp3")
            synth_fn(chunk, part_file)
            if not os.path.exists(part_file) or os.path.getsize(part_file) == 0:
                raise RuntimeError(f"Empty audio generated for chunk {idx}")
            part_paths.append(part_file)
        _stitch_mp3_files(part_paths, output_path)


class TTSService:
    @staticmethod
    def generate_podcast_audio(
        lesson_id: int,
        text_content: str = "",
        title: Optional[str] = None,
        lang: str = "vi",
        force_regenerate: bool = False,
    ) -> Dict[str, Any]:
        """
        Chuyển đổi văn bản bài giảng thành file âm thanh Podcast MP3 hoàn chỉnh (hỗ trợ chia chunk + ghép MP3
        cho bài giảng dài), ưu tiên `edge-tts`, fallback sang `gTTS` có gắn cờ `degraded=True`.
        """
        target_lang = "en" if str(lang or "vi").lower().startswith("en") else "vi"
        voice = EDGE_TTS_VOICES[target_lang]
        filename = f"podcast_lesson_{lesson_id}_{target_lang}.mp3"
        filepath = os.path.join(AUDIO_DIR, filename)
        hash_path = f"{filepath}.sha256"
        relative_url = f"/static/audios/{filename}"

        spoken_script = _build_podcast_script(
            lesson_id=lesson_id,
            text_content=text_content,
            title=title,
            target_lang=target_lang,
        )
        chunks = _split_tts_chunks(spoken_script, max_chars=MAX_CHUNK_CHARS)
        script_hash = hashlib.sha256(
            f"edge-tts-v2:{target_lang}:{voice}:{spoken_script}".encode("utf-8")
        ).hexdigest()

        # Chỉ dùng lại cache nếu kích thước hợp lệ và nội dung kịch bản khớp hoàn toàn
        if (
            not force_regenerate
            and os.path.exists(filepath)
            and os.path.getsize(filepath) > 2048
            and os.path.exists(hash_path)
        ):
            try:
                with open(hash_path, "r", encoding="utf-8") as hf:
                    if hf.read().strip() == script_hash:
                        return {
                            "filepath": filepath,
                            "relative_url": relative_url,
                            "filename": filename,
                            "transcript": spoken_script,
                            "lang": target_lang,
                            "voice": voice,
                            "provider": "cache",
                            "chunks_count": len(chunks),
                            "degraded": False,
                            "success": True,
                        }
            except Exception:
                pass

        # 1. Ưu tiên tổng hợp giọng đọc neural bằng edge-tts (theo từng chunk + ghép MP3)
        provider_used = None
        fallback_reason: Optional[str] = None
        last_error: Optional[str] = None
        try:
            logger.info(
                f"[*] Dang sinh audio podcast ({target_lang}, voice={voice}, {len(chunks)} chunks) cho Lesson #{lesson_id} qua edge-tts..."
            )
            _synthesize_chunks(
                chunks,
                filepath,
                lambda chunk_text, out_p: _synthesize_with_edge_tts(chunk_text, voice, out_p),
            )
            if os.path.exists(filepath) and os.path.getsize(filepath) > 1024:
                provider_used = "edge-tts"
            else:
                raise RuntimeError("edge-tts generated empty or invalid audio file")
        except Exception as edge_err:
            fallback_reason = str(edge_err)
            last_error = fallback_reason
            logger.warning(f"[!] edge-tts khong kha dung ({edge_err}), fallback sang gTTS...")
            if gTTS is not None:
                try:
                    def _gtts_save(chunk_text: str, out_p: str) -> None:
                        tts = gTTS(text=chunk_text, lang=target_lang, slow=False)
                        tts.save(out_p)

                    _synthesize_chunks(chunks, filepath, _gtts_save)
                    if os.path.exists(filepath) and os.path.getsize(filepath) > 1024:
                        provider_used = "gtts"
                except Exception as gtts_err:
                    last_error = f"edge-tts: {edge_err}; gTTS: {gtts_err}"
                    logger.error(f"[-] Loi sinh TTS qua ca edge-tts va gTTS: {gtts_err}")
            else:
                last_error = f"edge-tts: {edge_err}; gTTS khong duoc cai dat"
                logger.warning(f"[!] {last_error}")

        if provider_used:
            is_degraded = provider_used != "edge-tts"
            if not is_degraded:
                try:
                    with open(hash_path, "w", encoding="utf-8") as hf:
                        hf.write(script_hash)
                except Exception as hash_err:
                    logger.warning(f"[!] Khong the ghi file cache .sha256: {hash_err}")

            logger.info(
                f"[+] Da tao thanh cong file podcast ({provider_used}, {len(chunks)} chunks): {filepath} ({os.path.getsize(filepath)} bytes)"
            )

            res: Dict[str, Any] = {
                "filepath": filepath,
                "relative_url": relative_url,
                "filename": filename,
                "transcript": spoken_script,
                "lang": target_lang,
                "voice": voice if provider_used == "edge-tts" else f"gtts-{target_lang}",
                "provider": provider_used,
                "chunks_count": len(chunks),
                "degraded": is_degraded,
                "success": True,
            }
            if is_degraded and fallback_reason:
                res["fallback_reason"] = fallback_reason
            return res

        return {
            "filepath": None,
            "relative_url": None,
            "filename": filename,
            "transcript": spoken_script,
            "lang": target_lang,
            "voice": voice,
            "provider": "unavailable",
            "chunks_count": len(chunks),
            "degraded": True,
            "success": False,
            "error": last_error or "TTS_SYNTHESIS_FAILED",
        }

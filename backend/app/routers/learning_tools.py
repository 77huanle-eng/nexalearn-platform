"""
Router công cụ học tập thông minh (AI Educational Tools):
- Tóm tắt bài giảng (SummarizerService)
- Tạo âm thanh Podcast MP3 (TTSService) kèm đo thời lượng MP3 thực tế
- Tạo Flashcards & Mindmap JSON (FlashcardService)
- Tranh biện Socratic (Socratic Debate)
- Đánh giá Phỏng vấn (LLMService tier='reasoning') & Sinh câu hỏi phỏng vấn (LLMService tier='fast' + DB fallback)
- Trợ lý Coursera Coach AI trò chuyện thông minh theo ngữ cảnh bài học.
"""
from datetime import date, datetime, timedelta, timezone
import json
import os
import re
import unicodedata
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.realtime import event_hub
from app.core.security import get_current_user, get_optional_current_user
from app.db.session import get_db
from app.models.assessment import Certificate
from app.models.course import Course, CourseModule, Enrollment, InterviewQuestion, Lesson
from app.models.platform_sync import LearningActivityEvent, PartnerCourseProposal
from app.models.user import StudentProfile, User, UserRole
from app.models.video import VideoAsset, VideoNote, VideoSubtitle
from app.services.course_service import CourseService
from app.services.flashcard_service import FlashcardService
from app.services.llm_service import LLMService
from app.services.summarizer_service import SummarizerService, strip_lesson_metadata
from app.services.tts_service import TTSService

router = APIRouter(prefix="/api/v1/learning-tools", tags=["Learning Tools"])

_BITRATES_V1_L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0]
_BITRATES_V2_L3 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160, 0]
_SAMPLE_RATES = {
    3: [44100, 48000, 32000],  # MPEG 1
    2: [22050, 24000, 16000],  # MPEG 2
    0: [11025, 12000, 8000],   # MPEG 2.5
}


def measure_mp3_duration_seconds(filepath: Optional[str]) -> int:
    """Đo thời lượng thực tế (giây) của file MP3 bằng phân tích khung MPEG audio."""
    if not filepath or not os.path.isfile(filepath):
        return 0
    try:
        with open(filepath, "rb") as f:
            data = f.read()
    except OSError:
        return 0

    n = len(data)
    if n < 4:
        return 0

    pos = 0
    if data[:3] == b"ID3" and n >= 10:
        tag_size = (
            ((data[6] & 0x7F) << 21)
            | ((data[7] & 0x7F) << 14)
            | ((data[8] & 0x7F) << 7)
            | (data[9] & 0x7F)
        )
        pos = min(n, 10 + tag_size)

    total_seconds = 0.0
    frames_parsed = 0

    while pos + 4 <= n:
        if data[pos] != 0xFF or (data[pos + 1] & 0xE0) != 0xE0:
            pos += 1
            continue

        b1, b2 = data[pos + 1], data[pos + 2]
        ver_bits = (b1 >> 3) & 0x03
        layer_bits = (b1 >> 1) & 0x03
        br_idx = (b2 >> 4) & 0x0F
        sr_idx = (b2 >> 2) & 0x03
        padding = (b2 >> 1) & 0x01

        if ver_bits == 1 or layer_bits == 0 or br_idx in (0, 15) or sr_idx == 3:
            pos += 1
            continue

        sample_rate = _SAMPLE_RATES[ver_bits][sr_idx]
        if ver_bits == 3:
            # MPEG 1
            if layer_bits == 1:
                bitrate = _BITRATES_V1_L3[br_idx] * 1000
                samples = 1152
            elif layer_bits == 2:
                bitrate = _BITRATES_V1_L3[br_idx] * 1000
                samples = 1152
            else:
                bitrate = _BITRATES_V1_L3[br_idx] * 1000
                samples = 384
        else:
            # MPEG 2 / 2.5
            bitrate = _BITRATES_V2_L3[br_idx] * 1000
            samples = 384 if layer_bits == 3 else (1152 if layer_bits == 2 else 576)

        if bitrate <= 0 or sample_rate <= 0:
            pos += 1
            continue

        if layer_bits == 3:
            frame_len = ((12 * bitrate // sample_rate) + padding) * 4
        else:
            frame_len = ((samples // 8) * bitrate // sample_rate) + padding

        if frame_len < 4 or pos + frame_len > n:
            break

        total_seconds += samples / float(sample_rate)
        frames_parsed += 1
        pos += frame_len

    if frames_parsed == 0:
        return 0
    return max(1, int(round(total_seconds)))


def _format_duration_mmss(seconds: int) -> str:
    secs = max(0, int(seconds))
    return f"{secs // 60:02d}:{secs % 60:02d}"


def _extract_json_dict(raw_text: str) -> Optional[Dict[str, Any]]:
    if not raw_text:
        return None
    cleaned = raw_text.strip()
    fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned, flags=re.IGNORECASE)
    if fence_match:
        cleaned = fence_match.group(1).strip()
    try:
        parsed = json.loads(cleaned)
        return parsed if isinstance(parsed, dict) else None
    except Exception:
        match = re.search(r"\{[\s\S]*\}", cleaned)
        if match:
            try:
                parsed = json.loads(match.group(0))
                return parsed if isinstance(parsed, dict) else None
            except Exception:
                return None
    return None


class LessonToolRequest(BaseModel):
    lesson_id: int
    text_content: Optional[str] = None
    lang: Optional[str] = "vi"


class DebateRequest(BaseModel):
    argument: str = Field(..., min_length=3)
    lesson_id: Optional[int] = None


class InterviewRequest(BaseModel):
    question: str = Field(..., min_length=3)
    answer: str = Field(..., min_length=1)


class GenerateQuestionRequest(BaseModel):
    role: Optional[str] = "AI & Machine Learning Engineer"
    topic: Optional[str] = "LLMs & Multi-Agent Architecture"
    difficulty: Optional[str] = "Senior"


class GenerateRolePackRequest(BaseModel):
    role_prompt: str = Field(..., min_length=2, max_length=600)
    industry: Optional[str] = Field(default=None, max_length=120)
    difficulty: Optional[str] = Field(default="Mid", max_length=50)


class NoteRequest(BaseModel):
    lesson_id: int
    content: str
    timestamp_seconds: Optional[int] = 0
    timestamp: Optional[str] = None


class AskCoachRequest(BaseModel):
    lesson_id: Optional[int] = None
    question: str = Field(..., min_length=1)
    chat_history: Optional[List[Dict[str, str]]] = None


def _get_lesson_context(db: Session, lesson_id: int) -> str:
    """Lấy transcript hoặc nội dung bài học (đã làm sạch khối metadata JSON ẩn)."""
    subs = (
        db.query(VideoSubtitle)
        .join(VideoAsset, VideoSubtitle.video_asset_id == VideoAsset.id)
        .filter(VideoAsset.lesson_id == lesson_id)
        .all()
    )
    en_sub = next((s for s in subs if s.language_code == "en" and s.full_transcript), None)
    if en_sub:
        return strip_lesson_metadata(en_sub.full_transcript)
    any_sub = next((s for s in subs if s.full_transcript), None)
    if any_sub:
        return strip_lesson_metadata(any_sub.full_transcript)

    lesson = db.query(Lesson).filter(Lesson.id == lesson_id).first()
    if lesson and lesson.content:
        cleaned = strip_lesson_metadata(lesson.content)
        if cleaned:
            return cleaned
    if lesson and lesson.title:
        return f"Bài học {lesson.title}."

    return ""


def _verify_lesson_enrollment(lesson_id: Optional[int], user: User, db: Session) -> Optional[Course]:
    """
    Xác minh quyền truy cập các công cụ học tập cho bài học.
    Nếu bài học thuộc khóa học trả phí và user không phải ADMIN, bắt buộc phải có Enrollment ACTIVE hoặc COMPLETED.
    """
    if not lesson_id:
        return None

    is_admin = (
        getattr(user, "role", None) == UserRole.ADMIN
        or str(getattr(user, "role", "")).upper() == "ADMIN"
    )
    if is_admin:
        return None

    lesson = db.query(Lesson).filter(Lesson.id == lesson_id).first()
    if not lesson or not lesson.module_id:
        return None

    module = db.query(CourseModule).filter(CourseModule.id == lesson.module_id).first()
    if not module or not module.course_id:
        return None

    course = db.query(Course).filter(Course.id == module.course_id).first()
    if not course or getattr(course, "is_free", False):
        return None

    enrollment = (
        db.query(Enrollment)
        .filter(
            Enrollment.user_id == user.id,
            Enrollment.course_id == course.id,
            Enrollment.status.in_(["ACTIVE", "COMPLETED"]),
        )
        .first()
    )
    if not enrollment:
        raise HTTPException(
            status_code=403,
            detail="Bạn cần đăng ký khóa học này để sử dụng công cụ học tập.",
        )
    return course


@router.post("/summarize")
def summarize_lesson(
    req: LessonToolRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Tóm tắt nội dung bài giảng bằng AI (n8n lesson_factory -> Claude Haiku fast tier)."""
    if req.lesson_id:
        _verify_lesson_enrollment(req.lesson_id, current_user, db)
    lesson = db.query(Lesson).filter(Lesson.id == req.lesson_id).first()
    if not lesson and not (req.text_content and req.text_content.strip()):
        raise HTTPException(status_code=404, detail="Không tìm thấy bài học.")
    title = lesson.title if lesson else f"Bài học số {req.lesson_id}"
    content = (req.text_content or "").strip() or _get_lesson_context(db, req.lesson_id) or title
    summary = SummarizerService.summarize_lesson(
        transcript=content,
        target_lang=req.lang or "vi",
        lesson_id=req.lesson_id,
        title=title,
        user_id=current_user.id,
        db=db,
    )
    if summary.get("source") in ("fallback", "mock"):
        raise HTTPException(status_code=503, detail="Dịch vụ tóm tắt hiện không khả dụng.")
    return summary


@router.post("/podcast")
def generate_podcast_post(
    req: LessonToolRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Endpoint POST sinh hoặc lấy podcast của bài học."""
    if req.lesson_id:
        _verify_lesson_enrollment(req.lesson_id, current_user, db)
    return get_podcast(
        lesson_id=req.lesson_id,
        lang=req.lang or "vi",
        force_regenerate=False,
        current_user=current_user,
        db=db,
    )


@router.post("/flashcards")
def generate_flashcards_post(
    req: LessonToolRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Endpoint POST sinh flashcards và sơ đồ mindmap của bài học."""
    if req.lesson_id:
        _verify_lesson_enrollment(req.lesson_id, current_user, db)
    lesson = db.query(Lesson).filter(Lesson.id == req.lesson_id).first()
    if not lesson and not (req.text_content and req.text_content.strip()):
        raise HTTPException(status_code=404, detail="Không tìm thấy bài học.")
    title = lesson.title if lesson else f"Bài học số {req.lesson_id}"
    content = (req.text_content or "").strip() or _get_lesson_context(db, req.lesson_id) or title
    flashcard_data = FlashcardService.generate_cards_and_mindmap(
        lesson_title=title,
        content=content,
        lesson_id=req.lesson_id,
        user_id=current_user.id,
        db=db,
        target_lang=req.lang or "vi",
    )
    if flashcard_data.get("source") in ("fallback", "mock"):
        raise HTTPException(status_code=503, detail="Dịch vụ tạo thẻ ôn tập hiện không khả dụng.")
    return {
        "cards": flashcard_data.get("cards", []),
        "flashcards": flashcard_data.get("flashcards", []),
        "mindmap": flashcard_data.get("mindmap", {}),
        "mindmap_nodes": flashcard_data.get("mindmap_nodes", []),
        "source": flashcard_data.get("source", "fallback"),
    }


def _build_concise_podcast_input(
    db: Session,
    lesson_id: int,
    title: str,
    raw_content: str,
    target_lang: str,
    user_id: int,
    max_chars: int = 2200,
) -> str:
    """
    Rút gọn nội dung bài giảng thành kịch bản nói súc tích (~1800-2200 ký tự)
    từ tóm tắt AI (có cache trong Lesson.content) hoặc transcript đã cắt gọn theo câu,
    tránh dịch/TTS đồng bộ quá nhiều đoạn gây timeout trên GET.
    """
    cleaned = re.sub(r"\s+", " ", (raw_content or "").strip())
    if len(cleaned) <= max_chars:
        return cleaned

    try:
        summary_data = SummarizerService.summarize_lesson(
            transcript=cleaned,
            target_lang=target_lang,
            lesson_id=lesson_id,
            title=title,
            user_id=user_id,
            db=db,
        )
        summary_text = (summary_data.get("summary") or "").strip()
        key_points = [
            str(kp).strip()
            for kp in (summary_data.get("key_points") or [])
            if str(kp).strip()
        ]
        parts: List[str] = []
        if summary_text:
            parts.append(summary_text)
        if key_points:
            joined_kp = " ".join(
                kp if kp.endswith((".", "!", "?")) else f"{kp}."
                for kp in key_points[:6]
            )
            parts.append(joined_kp)
        distilled = re.sub(r"\s+", " ", " ".join(parts)).strip()
        if distilled:
            cleaned = distilled
    except Exception:
        pass

    if len(cleaned) <= max_chars:
        return cleaned

    head = cleaned[:max_chars]
    cut = max(head.rfind(". "), head.rfind("! "), head.rfind("? "))
    if cut >= max_chars // 2:
        return head[: cut + 1].strip()
    return head.rstrip() + "..."


@router.get("/podcast/{lesson_id}")
def get_podcast(
    lesson_id: int,
    lang: str = Query("vi"),
    force_regenerate: bool = Query(False),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lấy hoặc sinh mới file Podcast âm thanh của bài học theo đúng ngôn ngữ yêu cầu và đo thời lượng MP3 thực tế."""
    _verify_lesson_enrollment(lesson_id, current_user, db)
    lesson = db.query(Lesson).filter(Lesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài học.")

    title = lesson.title
    raw_content = _get_lesson_context(db, lesson_id) or f"Bài học {title}."
    target_lang = "en" if str(lang or "vi").lower().startswith("en") else "vi"
    concise_content = _build_concise_podcast_input(
        db=db,
        lesson_id=lesson_id,
        title=title,
        raw_content=raw_content,
        target_lang=target_lang,
        user_id=current_user.id,
        max_chars=2200,
    )

    active = TTSService.generate_podcast_audio(
        lesson_id=lesson_id,
        text_content=concise_content,
        title=title,
        lang=target_lang,
        force_regenerate=force_regenerate,
    )
    audio_path = active.get("filepath") or ""
    dur_sec = measure_mp3_duration_seconds(audio_path) if os.path.isfile(audio_path) else 0
    active_url = active.get("relative_url")
    if not active.get("success") or not active_url or dur_sec <= 0:
        raise HTTPException(status_code=503, detail="Chưa tạo được MP3 hợp lệ. Vui lòng thử lại.")

    dur_str = _format_duration_mmss(dur_sec)
    active_transcript = active.get("transcript") or (
        f"Welcome to the AI audio summary for {title}."
        if target_lang == "en"
        else f"Bản tóm tắt âm thanh bài học {title}."
    )

    audio_dir = os.path.dirname(active.get("filepath") or "")
    other_lang = "en" if target_lang == "vi" else "vi"
    other_filename = f"podcast_lesson_{lesson_id}_{other_lang}.mp3"
    other_path = os.path.join(audio_dir, other_filename) if audio_dir else ""
    other_cached_url = (
        f"/static/audios/{other_filename}"
        if other_path and os.path.isfile(other_path) and os.path.getsize(other_path) > 2048
        else None
    )

    return {
        "title": f"AI Deep Dive: {title}",
        "lang": target_lang,
        "audio_url": active_url,
        "transcript": active_transcript,
        "audio_url_vi": active_url if target_lang == "vi" else other_cached_url,
        "audio_url_en": active_url if target_lang == "en" else other_cached_url,
        "transcript_vi": active_transcript if target_lang == "vi" else None,
        "transcript_en": active_transcript if target_lang == "en" else None,
        "duration": dur_str,
        "duration_seconds": dur_sec,
        "degraded": not bool(active.get("success", True)),
        "host_name": "NexaLearn AI Podcast Host",
        "description": (
            f"AI audio summary for {title}."
            if target_lang == "en"
            else f"Bản thu âm tóm lược kiến thức bài học {title}."
        ),
    }


@router.get("/flashcards/{lesson_id}")
def get_flashcards(
    lesson_id: int,
    lang: str = Query("vi"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lấy hoặc sinh Flashcards và sơ đồ Mindmap của bài học qua n8n/Claude."""
    _verify_lesson_enrollment(lesson_id, current_user, db)
    lesson = db.query(Lesson).filter(Lesson.id == lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài học.")

    title = lesson.title
    content = _get_lesson_context(db, lesson_id) or title
    flashcard_data = FlashcardService.generate_cards_and_mindmap(
        lesson_title=title,
        content=content,
        lesson_id=lesson_id,
        user_id=current_user.id,
        db=db,
        target_lang=lang,
    )
    if flashcard_data.get("source") in ("fallback", "mock"):
        raise HTTPException(status_code=503, detail="Dịch vụ tạo thẻ ôn tập hiện không khả dụng.")
    cards = flashcard_data.get("flashcards", [])
    return {
        "cards": cards,
        "flashcards": cards,
        "mindmap": flashcard_data.get("mindmap", {}),
        "mindmap_nodes": flashcard_data.get("mindmap_nodes", []),
        "source": flashcard_data.get("source", "fallback"),
    }


def _calculate_learning_streak(db: Session, user_id: int) -> int:
    """Tính chuỗi ngày học liên tiếp từ bảng learning_activity_events."""
    rows = (
        db.query(func.date(LearningActivityEvent.created_at))
        .filter(LearningActivityEvent.user_id == user_id)
        .distinct()
        .order_by(func.date(LearningActivityEvent.created_at).desc())
        .all()
    )
    active_dates = set()
    for (raw_d,) in rows:
        if raw_d is None:
            continue
        if isinstance(raw_d, datetime):
            active_dates.add(raw_d.date())
        elif isinstance(raw_d, date):
            active_dates.add(raw_d)
        else:
            try:
                active_dates.add(date.fromisoformat(str(raw_d)[:10]))
            except ValueError:
                continue

    if not active_dates:
        return 0

    cursor = max(active_dates)
    streak = 0
    while cursor in active_dates:
        streak += 1
        cursor = cursor - timedelta(days=1)
    return streak


def _record_learning_activity_and_sync_profile(
    db: Optional[Session],
    user_id: int,
    event_type: str,
    score: Optional[float],
    metadata_json: Dict[str, Any],
) -> Dict[str, Any]:
    if db is None:
        return {"streak": 0, "skill_score": 0.0}
    event = LearningActivityEvent(
        user_id=user_id,
        event_type=event_type,
        score=score,
        metadata_json=metadata_json,
    )
    db.add(event)
    db.flush()

    streak_info = CourseService.compute_user_streak(db, user_id)
    calculated_streak = streak_info["current_streak"]

    profile = db.query(StudentProfile).filter(StudentProfile.user_id == user_id).first()
    if profile is None:
        profile = StudentProfile(
            user_id=user_id,
            learner_id=f"LRN-{user_id:06d}",
            skill_score=0.0,
            learning_streak=0,
        )
        db.add(profile)
        db.flush()

    profile.learning_streak = calculated_streak

    current_skill = float(profile.skill_score or 0.0)
    if score is not None:
        delta = max(0.5, round(float(score) / 25.0, 2))
    else:
        delta = 1.5
    profile.skill_score = min(100.0, round(current_skill + delta, 2))

    db.commit()
    db.refresh(event)
    db.refresh(profile)

    skill_val = float(profile.skill_score or 0.0)
    streak_val = int(profile.learning_streak or 0)

    event_hub.publish_user_sync(
        user_id,
        "PROFILE_UPDATED",
        {
            "user_id": user_id,
            "skill_score": skill_val,
            "learning_streak": streak_val,
            "event_type": event_type,
            "activity_id": event.id,
        },
    )
    event_hub.publish_user_sync(
        user_id,
        "STREAK_UPDATED",
        {
            "user_id": user_id,
            "learning_streak": streak_val,
            "event_type": event_type,
            "activity_id": event.id,
        },
    )
    event_hub.publish_admins_sync(
        "ADMIN_TELEMETRY_UPDATED",
        {
            "source": event_type.lower(),
            "user_id": user_id,
            "score": float(score) if score is not None else None,
            "activity_id": event.id,
        },
    )
    return {
        "activity_id": event.id,
        "learning_streak": streak_val,
        "skill_score": skill_val,
    }


@router.post("/debate")
def socratic_debate(
    req: DebateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Tranh biện Socratic: AI phản biện lập luận học viên bám sát bài học hiện tại (tier='fast')."""
    lesson_context_snippet = ""
    if req.lesson_id:
        _verify_lesson_enrollment(req.lesson_id, current_user, db)
        lesson_obj = db.query(Lesson).filter(Lesson.id == req.lesson_id).first()
        ctx_text = _get_lesson_context(db, req.lesson_id)
        lesson_header = f"Bài học hiện tại: {lesson_obj.title}\n" if lesson_obj and lesson_obj.title else ""
        if lesson_header or ctx_text:
            lesson_context_snippet = f"{lesson_header}Nội dung bài học:\n{ctx_text[:1500]}\n\n"

    system_prompt = (
        "Bạn là NexaLearn AI Socratic Mentor — Cố vấn phản biện học thuật chuyên sâu của nền tảng NexaLearn.\n"
        "QUY TẮC BẮT BUỘC VỀ NGÔN NGỮ:\n"
        "- Luôn nhận diện và trả lời bằng ĐÚNG ngôn ngữ của học viên. Nếu học viên viết tiếng Việt (hoặc băn khoăn về bài học), BẮT BUỘC trả lời 100% bằng Tiếng Việt tự nhiên, ân cần, tôn trọng và giàu tính gợi mở.\n"
        "PHƯƠNG PHÁP TRANH BIỆN SOCRATIC:\n"
        "1. Luôn đồng cảm và thấu hiểu góc nhìn hoặc băn khoăn của học viên (nhất là khi học viên nói 'khó hiểu' hoặc chưa nắm rõ).\n"
        "2. Bóc tách vấn đề theo ngữ cảnh bài học đang mở, đưa ra góc nhìn mở rộng hoặc phản ví dụ gợi mở.\n"
        "3. Đặt 1 câu hỏi sâu sắc hoặc gợi ý thực tế để học viên tự khám phá bản chất vấn đề."
    )
    llm = LLMService(tier="fast")
    if llm.is_mock:
        raise HTTPException(status_code=503, detail="Dịch vụ AI Socratic chưa được cấu hình ANTHROPIC_API_KEY.")
    reply = llm.generate_content(
        prompt=f"{lesson_context_snippet}Luận điểm của học viên:\n\"{req.argument}\"",
        system_instruction=system_prompt,
        tier="fast",
        db=db,
        user_id=current_user.id,
        feature="socratic_debate",
    )
    sync_meta = _record_learning_activity_and_sync_profile(
        db=db,
        user_id=current_user.id,
        event_type="DEBATE",
        score=None,
        metadata_json={
            "user_argument": req.argument,
            "ai_counter_argument": reply,
        },
    )
    return {
        "user_argument": req.argument,
        "ai_counter_argument": reply,
        **sync_meta,
    }


@router.post("/interview")
def evaluate_interview(
    req: InterviewRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Chấm điểm và phân tích câu trả lời phỏng vấn theo chuẩn Hội đồng Tuyển dụng Doanh nghiệp.
    Đánh giá công tâm, nghiêm túc, thẳng thắn; không bao giờ cho điểm dễ dãi nếu trả lời hời hợt hoặc sai kiến thức.
    """
    clean_ans = (req.answer or "").strip()
    words = clean_ans.split()
    ans_lower = clean_ans.lower()

    # Pre-flight check: Phát hiện câu trả lời đầu hàng, vô nghĩa, spam hoặc quá ngắn
    giveup_phrases = [
        "không biết", "em không biết", "chịu", "ko biet", "ko rõ", "không rõ",
        "chưa học", "bỏ qua", "tôi không biết", "chưa biết", "chua biet", "em chiu",
        "k biet", "chịu thôi", "khong biet", "chịu ạ", "em chịu ạ", "chua hoc qua"
    ]
    is_giveup = any(p in ans_lower for p in giveup_phrases) and len(words) <= 12
    is_too_short = len(words) < 4
    is_gibberish = (len(clean_ans) > 5 and len(set(clean_ans.replace(" ", "").lower())) <= 3) or clean_ans in ("?", "...", "!", "123", "asdf", "test", "abc")

    if is_giveup or is_too_short or is_gibberish:
        fail_score = 10 if (is_giveup or is_gibberish) else 20
        evaluation = {
            "overall_score": fail_score,
            "technical_score": 5,
            "clarity_score": 15,
            "problem_solving_score": 5,
            "practical_score": 5,
            "verdict": "CHƯA ĐẠT",
            "verdict_badge": "REJECTED",
            "feedback": (
                "Ứng viên chưa cung cấp câu trả lời có giá trị chuyên môn cho câu hỏi này. "
                "Trong một buổi phỏng vấn thực tế, việc bỏ trống, trả lời cộc lốc hoặc nói 'không biết' "
                "mà không có tư duy suy luận sẽ khiến bạn bị đánh trượt phỏng vấn ngay lập tức."
            ),
            "strengths": [],
            "improvements": [
                "Cần chủ động trình bày các hiểu biết cơ bản liên quan đến chủ đề thay vì bỏ cuộc",
                "Nếu chưa nắm chắc, hãy trình bày cách bạn sẽ tra cứu tài liệu và tiếp cận giải quyết vấn đề",
            ],
            "suggested_follow_up": f"Bạn có thể giải thích định nghĩa cơ bản nhất mà bạn biết về câu hỏi: '{req.question[:60]}'?",
            "model_answer": f"Để trả lời đạt chuẩn cho câu hỏi này, ứng viên cần nêu rõ khái niệm cốt lõi, cơ chế vận hành nội tại và một ví dụ ứng dụng thực tế.",
            "source": "rigorous_rubric_preflight",
        }
        sync_meta = _record_learning_activity_and_sync_profile(
            db=db,
            user_id=current_user.id,
            event_type="MOCK_INTERVIEW",
            score=fail_score,
            metadata_json={
                "question": req.question,
                "answer": req.answer,
                **evaluation,
            },
        )
        return {**evaluation, **sync_meta}

    llm = LLMService(tier="reasoning")

    prompt = f"""
    Bạn là Giám Khảo / Hội đồng Tuyển dụng Kỹ thuật Cấp cao của hệ thống NexaLearn.
    Hãy đóng vai một Người Phỏng Vấn (Interviewer) kỳ cựu: sắc bén, công tâm, đòi hỏi cao và tuyệt đối KHÔNG cho điểm dễ dãi.

    CÂU HỎI PHỎNG VẤN:
    "{req.question}"

    CÂU TRẢ LỜI CỦA ỨNG VIÊN:
    "{req.answer}"

    BẢNG TIÊU CHÍ ĐÁNH GIÁ CÔNG TÂM (RIGOROUS EVALUATION RUBRIC):
    1. 0 - 30 điểm (RẤT KÉM / TRƯỢT NGAY - REJECTED):
       - Câu trả lời lạc đề, vô nghĩa, sai lệch kiến thức cơ bản nghiêm trọng, hoặc thể hiện thái độ đối phó.
    2. 35 - 50 điểm (DƯỚI CHUẨN / CẦN CẢI THIỆN LỚN - CONDITIONAL FAIL):
       - Chỉ nêu được vài từ khóa nhưng định nghĩa sai bản chất, giải thích hời hợt, không nêu được nguyên lý hoạt động, không có ví dụ.
    3. 55 - 70 điểm (ĐẠT MỨC CƠ BẢN - AVERAGE PASS):
       - Trả lời đúng các ý căn bản theo sách giáo khoa, nhưng còn chung chung, thiếu chiều sâu thực tế, chưa nêu được trade-offs (đánh đổi kỹ thuật) hoặc cách giải quyết khi có lỗi/tải cao.
    4. 75 - 85 điểm (TỐT / ĐẠT TIÊU CHUẨN DOANH NGHIỆP - HIRE):
       - Trả lời chính xác, logic mạch lạc, có ví dụ cụ thể, giải thích rõ nguyên lý vận hành và xử lý được các tình huống thường gặp.
    5. 86 - 98 điểm (XUẤT SẮC / CẤP ĐỘ SENIOR / LEAD - STRONG HIRE):
       - Kiến thức chuyên sâu, phân tích đa chiều (hiệu năng, bảo mật, chi phí, khả năng mở rộng), đưa ra kiến trúc tối ưu và bài học thực chiến sâu sắc.

    YÊU CẦU ĐẦU RA:
    - Phải chỉ rõ ứng viên nói đúng điểm nào và SAI / THIẾU điểm nào.
    - Điểm mạnh (strengths): Chỉ liệt kê nếu ứng viên THỰC SỰ có điểm sáng (nếu câu trả lời kém, để mảng rỗng []).
    - Điểm cần cải thiện (improvements): Liệt kê 2-3 điểm cụ thể, chỉ rõ kiến thức bị hổng.
    - Câu hỏi đào sâu (suggested_follow_up): Phải là 1 câu hỏi phản biện xoáy thẳng vào điểm yếu hoặc lỗ hổng trong câu trả lời vừa rồi để thử thách ứng viên tiếp.
    - Câu trả lời mẫu (model_answer): Viết 2-3 câu ngắn gọn thể hiện câu trả lời chuẩn mực cấp độ Senior để ứng viên học hỏi.

    Trả về DUY NHẤT một JSON hợp lệ:
    {{
        "technical_score": <số từ 0 đến 100>,
        "clarity_score": <số từ 0 đến 100>,
        "problem_solving_score": <số từ 0 đến 100>,
        "practical_score": <số từ 0 đến 100>,
        "overall_score": <số từ 0 đến 100>,
        "verdict": "<XUẤT SẮC | ĐẠT YÊU CẦU | CẦN CẢI THIỆN | CHƯA ĐẠT>",
        "verdict_badge": "<STRONG_HIRE | HIRE | LEANING_HIRE | REJECTED>",
        "feedback": "<nhận xét sắc sảo, công tâm, chuyên nghiệp 3-4 câu>",
        "strengths": ["<điểm mạnh thực tế 1>", "<điểm mạnh 2>"],
        "improvements": ["<lỗ hổng cần khắc phục 1>", "<lỗ hổng 2>"],
        "suggested_follow_up": "<câu hỏi đào sâu sắc bén>",
        "model_answer": "<câu trả lời chuẩn mực của Senior 2-3 câu>"
    }}
    """
    raw_res = llm.generate_content(
        prompt=prompt,
        system_instruction="Chỉ trả về JSON định dạng chuẩn. Đánh giá khách quan, chi tiết, điểm số sát với chất lượng câu trả lời.",
        tier="reasoning",
        db=db,
        temperature=0.1,
        user_id=current_user.id,
        feature="mock_interview",
    )
    parsed = _extract_json_dict(raw_res)
    if not parsed:
        raise HTTPException(
            status_code=502,
            detail="Không thể phân tích kết quả chấm điểm từ mô hình AI. Vui lòng thử lại.",
        )

    def _clamp_score(val: Any, default: int = 0) -> int:
        try:
            return max(0, min(100, int(round(float(val)))))
        except (TypeError, ValueError):
            return default

    tech = _clamp_score(parsed.get("technical_score"), 40)
    clarity = _clamp_score(parsed.get("clarity_score"), 40)
    prob = _clamp_score(parsed.get("problem_solving_score"), 40)
    practical = _clamp_score(parsed.get("practical_score"), (tech + prob) // 2)
    overall = _clamp_score(parsed.get("overall_score"), (tech + clarity + prob + practical) // 4)

    # Đảm bảo phân loại Verdict tương xứng với điểm số thực tế
    if overall >= 85:
        verdict = parsed.get("verdict") or "XUẤT SẮC"
        badge = "STRONG_HIRE"
    elif overall >= 70:
        verdict = parsed.get("verdict") or "ĐẠT YÊU CẦU"
        badge = "HIRE"
    elif overall >= 50:
        verdict = parsed.get("verdict") or "CẦN CẢI THIỆN"
        badge = "LEANING_HIRE"
    else:
        verdict = parsed.get("verdict") or "CHƯA ĐẠT"
        badge = "REJECTED"

    strengths = parsed.get("strengths") if isinstance(parsed.get("strengths"), list) else []
    if overall < 50:
        strengths = []  # Câu trả lời trượt không có điểm mạnh sáo rỗng

    improvements = parsed.get("improvements") if isinstance(parsed.get("improvements"), list) else []
    if not improvements:
        improvements = ["Cần bổ sung thêm ví dụ thực tế và giải pháp mở rộng quy mô."]

    evaluation = {
        "overall_score": overall,
        "technical_score": tech,
        "clarity_score": clarity,
        "problem_solving_score": prob,
        "practical_score": practical,
        "verdict": verdict,
        "verdict_badge": badge,
        "feedback": str(parsed.get("feedback") or "Đã hoàn thành đánh giá phỏng vấn."),
        "strengths": strengths,
        "improvements": improvements,
        "suggested_follow_up": str(
            parsed.get("suggested_follow_up")
            or "Nếu hệ thống gặp tải đột biến hoặc lỗi kết nối, giải pháp của bạn sẽ ứng phó như thế nào?"
        ),
        "model_answer": str(
            parsed.get("model_answer")
            or f"Câu trả lời chuẩn mực cần giải thích rõ bản chất của {req.question[:50]}, phân tích trade-offs và quy trình xử lý thực tế."
        ),
        "source": "rigorous_enterprise_evaluator",
    }

    sync_meta = _record_learning_activity_and_sync_profile(
        db=db,
        user_id=current_user.id,
        event_type="MOCK_INTERVIEW",
        score=overall,
        metadata_json={
            "question": req.question,
            "answer": req.answer,
            **evaluation,
        },
    )

    return {
        **evaluation,
        **sync_meta,
    }


@router.get("/interview/history")
def get_interview_history(
    limit: int = Query(50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lấy lịch sử các phiên đánh giá Mock Interview thực tế đã lưu của học viên."""
    rows = (
        db.query(LearningActivityEvent)
        .filter(
            LearningActivityEvent.user_id == current_user.id,
            LearningActivityEvent.event_type == "MOCK_INTERVIEW",
        )
        .order_by(LearningActivityEvent.created_at.desc(), LearningActivityEvent.id.desc())
        .limit(limit)
        .all()
    )
    items = []
    for row in rows:
        meta = row.metadata_json if isinstance(row.metadata_json, dict) else {}
        created_iso = None
        if row.created_at is not None:
            created_iso = (
                row.created_at.replace(tzinfo=timezone.utc).isoformat()
                if row.created_at.tzinfo is None
                else row.created_at.isoformat()
            )
        items.append(
            {
                "id": row.id,
                "score": float(row.score) if row.score is not None else meta.get("overall_score"),
                "question": meta.get("question", ""),
                "answer": meta.get("answer", ""),
                "evaluation": meta,
                "metadata_json": meta,
                "created_at": created_iso,
            }
        )
    return items


@router.post("/interview/generate-question")
def generate_interview_question(
    req: GenerateQuestionRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Sinh câu hỏi phỏng vấn kỹ thuật bằng LLMService(tier='fast') với fallback truy vấn bảng InterviewQuestion."""
    role = req.role or "AI & Machine Learning Engineer"
    topic = req.topic or "LLMs & Multi-Agent Architecture"
    difficulty = req.difficulty or "Senior"

    llm = LLMService(tier="fast")
    if not llm.is_mock:
        prompt = f"""
        Bạn là Chuyên gia phỏng vấn kỹ thuật cấp cao.
        Hãy sinh 1 câu hỏi phỏng vấn kỹ thuật sắc bén:
        - Vị trí (Role): {role}
        - Chuyên đề (Topic): {topic}
        - Cấp độ (Difficulty): {difficulty}

        Trả về DUY NHẤT một chuỗi JSON hợp lệ:
        {{
            "role": "{role}",
            "topic": "{topic}",
            "difficulty": "{difficulty}",
            "question": "<Nội dung câu hỏi phỏng vấn thực tế, có bối cảnh bài toán kỹ thuật rõ ràng>",
            "key_points_expected": ["<Tiêu chí đánh giá 1>", "<Tiêu chí đánh giá 2>", "<Tiêu chí đánh giá 3>"],
            "sample_good_answer": "<Tóm tắt 2 câu trả lời chuẩn mực>"
        }}
        """
        try:
            raw = llm.generate_content(
                prompt=prompt,
                system_instruction="Chỉ trả về JSON hợp lệ.",
                tier="fast",
                db=db,
                temperature=0.4,
            )
        except Exception as exc:
            raise HTTPException(
                status_code=502,
                detail=f"Không thể gọi mô hình AI để sinh câu hỏi phỏng vấn: {exc}",
            )

        parsed = _extract_json_dict(raw)
        if not parsed or not parsed.get("question"):
            raise HTTPException(
                status_code=502,
                detail="Mô hình AI trả về dữ liệu câu hỏi phỏng vấn không hợp lệ.",
            )
        parsed.setdefault("role", role)
        parsed.setdefault("topic", topic)
        parsed.setdefault("difficulty", difficulty)
        parsed.setdefault("key_points_expected", [])
        parsed.setdefault("sample_good_answer", "")
        parsed["source"] = "anthropic_fast"
        return parsed

    # DB Fallback từ bảng interview_questions trong MySQL
    query = db.query(InterviewQuestion)
    filtered = query.filter(
        InterviewQuestion.role.ilike(f"%{role.split()[0]}%"),
        InterviewQuestion.difficulty.ilike(f"%{difficulty}%"),
    ).order_by(func.rand()).first()
    if not filtered:
        filtered = query.filter(InterviewQuestion.role.ilike(f"%{role.split()[0]}%")).order_by(func.rand()).first()
    if not filtered:
        filtered = query.order_by(func.rand()).first()

    if not filtered:
        raise HTTPException(
            status_code=503,
            detail="Không thể sinh câu hỏi phỏng vấn (AI offline và chưa có câu hỏi mẫu trong CSDL).",
        )

    return {
        "id": filtered.id,
        "role": filtered.role or role,
        "topic": filtered.topic or topic,
        "difficulty": filtered.difficulty or difficulty,
        "question": filtered.question,
        "key_points_expected": filtered.key_points_expected or [],
        "sample_good_answer": "",
        "source": "database_fallback",
    }


@router.post("/interview/generate-role-pack")
def generate_interview_role_pack(
    req: GenerateRolePackRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Sinh trọn bộ 4 giai đoạn phỏng vấn thực tế bằng AI cho bất kỳ ngành nghề / vị trí nào."""
    role_prompt = req.role_prompt.strip()
    difficulty = (req.difficulty or "Mid").strip()
    industry_hint = (req.industry or "").strip()

    llm = LLMService(tier="fast")
    if llm.is_mock:
        raise HTTPException(
            status_code=503,
            detail="Dịch vụ AI tạo bộ đề phỏng vấn chưa khả dụng (thiếu ANTHROPIC_API_KEY).",
        )

    prompt = f"""
    Bạn là Chuyên gia Tuyển dụng & Thiết kế Quy trình Phỏng vấn Đa ngành của hệ thống NexaLearn.
    Người dùng muốn luyện phỏng vấn cho vị trí / ngành nghề sau:
    - Mô tả vị trí / ngành nghề: "{role_prompt}"
    - Nhóm ngành gợi ý (nếu có): "{industry_hint or 'Tự phân loại phù hợp'}"
    - Cấp độ năng lực: "{difficulty}"

    Hãy thiết kế TRỌN BỘ 4 giai đoạn phỏng vấn chuẩn doanh nghiệp thực tế bằng Tiếng Việt (sát thực tế ngành nghề này, KHÔNG gượng ép sang lập trình nếu đây là ngành phi-IT).
    Chỉ đặt `"is_coding": true` nếu đây thực sự là vị trí lập trình/kỹ sư phần mềm/AI/data cần viết code; các ngành khác đặt `"is_coding": false` và thiết kế bài thực hành Case Study / Xử lý tình huống thực tế ở Giai đoạn 3.

    Trả về DUY NHẤT một đối tượng JSON hợp lệ theo đúng cấu trúc sau:
    {{
        "role": "<Tên vị trí ứng tuyển chuẩn, súc tích>",
        "industry": "<Tên nhóm ngành, VD: Kinh tế & Tài chính, Marketing & Sales, Công nghệ & AI, Y tế, Luật, Logistics...>",
        "topic": "<Chuyên đề trọng tâm ngắn gọn>",
        "icon": "<1 emoji đại diện ngành>",
        "is_coding": false,
        "stage1": {{
            "question": "<Câu hỏi mở đầu & giới thiệu CV sát vị trí và cấp độ {difficulty}>",
            "tips": ["<Gợi ý ghi điểm 1>", "<Gợi ý ghi điểm 2>", "<Gợi ý ghi điểm 3>"]
        }},
        "stage2": {{
            "topic": "<Chủ đề chuyên sâu>",
            "question": "<Câu hỏi chuyên môn sâu sắc sát thực tế công việc>",
            "key_points_expected": ["<Ý chính kỳ vọng 1>", "<Ý chính kỳ vọng 2>", "<Ý chính kỳ vọng 3>"]
        }},
        "stage3": {{
            "title": "<Tiêu đề bài thực hành / tình huống thực tế hoặc bài code>",
            "mode": "case_study",
            "lang": "python",
            "description": "<Đề bài chi tiết, dữ kiện thực tế và yêu cầu đầu ra rõ ràng>",
            "starterCode": "<Khung dàn ý trả lời Case Study hoặc code khung khởi tạo nếu is_coding=true>"
        }},
        "stage4_questions": [
            {{"question": "<Câu hỏi ngược thông minh 1 ứng viên nên hỏi nhà tuyển dụng ngành này>", "whyItWins": "<Lý do ghi điểm>"}},
            {{"question": "<Câu hỏi ngược thông minh 2>", "whyItWins": "<Lý do ghi điểm>"}},
            {{"question": "<Câu hỏi ngược thông minh 3>", "whyItWins": "<Lý do ghi điểm>"}}
        ]
    }}
    """

    try:
        raw = llm.generate_content(
            prompt=prompt,
            system_instruction="Chỉ trả về DUY NHẤT JSON hợp lệ bằng Tiếng Việt. Thiết kế nội dung phỏng vấn chuyên sâu, sát đúng ngành nghề được yêu cầu.",
            tier="fast",
            db=db,
            max_tokens=2200,
            temperature=0.4,
            user_id=current_user.id,
            feature="interview_role_pack",
        )
    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Không thể gọi AI tạo bộ đề phỏng vấn: {exc}",
        )

    parsed = _extract_json_dict(raw)
    if not parsed or not parsed.get("role") or not isinstance(parsed.get("stage1"), dict):
        raise HTTPException(
            status_code=502,
            detail="AI trả về cấu trúc bộ phỏng vấn chưa hợp lệ. Vui lòng thử lại.",
        )

    is_coding = bool(parsed.get("is_coding", False))
    stage3 = parsed.get("stage3") if isinstance(parsed.get("stage3"), dict) else {}
    stage3["mode"] = "coding" if is_coding else "case_study"
    stage3.setdefault("lang", "python")
    stage3.setdefault("title", f"Bài thực hành tình huống cho vị trí {parsed['role']}")
    stage3.setdefault("description", "Phân tích tình huống thực tế và đề xuất phương án xử lý chi tiết.")
    stage3.setdefault(
        "starterCode",
        "1. Phân tích vấn đề & mục tiêu:\n- ...\n\n2. Phương án triển khai chi tiết:\n- ...\n\n3. Chỉ số đo lường & quản trị rủi ro:\n- ..."
        if not is_coding
        else "# Viết lời giải của bạn tại đây\n",
    )

    stage2 = parsed.get("stage2") if isinstance(parsed.get("stage2"), dict) else {}
    stage2.setdefault("topic", parsed.get("topic") or parsed["role"])
    stage2.setdefault("question", f"Hãy phân tích một thách thức chuyên môn quan trọng nhất của vị trí {parsed['role']} ở cấp độ {difficulty}.")
    stage2.setdefault("key_points_expected", [])

    stage1 = parsed.get("stage1") if isinstance(parsed.get("stage1"), dict) else {}
    stage1.setdefault("tips", [])

    stage4_raw = parsed.get("stage4_questions") if isinstance(parsed.get("stage4_questions"), list) else []
    stage4_clean = [
        {
            "id": idx + 1,
            "question": str(item.get("question", "")).strip(),
            "whyItWins": str(item.get("whyItWins", "")).strip() or "Thể hiện sự chủ động và hiểu sâu về ngành nghề.",
        }
        for idx, item in enumerate(stage4_raw)
        if isinstance(item, dict) and str(item.get("question", "")).strip()
    ]

    return {
        "role": str(parsed["role"]).strip(),
        "industry": str(parsed.get("industry") or industry_hint or "Đa ngành (AI Tạo)").strip(),
        "topic": str(parsed.get("topic") or role_prompt[:80]).strip(),
        "icon": str(parsed.get("icon") or "🎯").strip()[:4],
        "badge": "AI Tạo",
        "difficulty": difficulty,
        "is_coding": is_coding,
        "stage1": stage1,
        "stage2": stage2,
        "stage3": stage3,
        "stage4_questions": stage4_clean,
    }


@router.post("/notes")
def save_learning_note(
    req: NoteRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lưu ghi chú học tập vào sổ tay cá nhân (kiểm tra Lesson tồn tại)."""
    if req.lesson_id:
        _verify_lesson_enrollment(req.lesson_id, current_user, db)
    lesson = db.query(Lesson).filter(Lesson.id == req.lesson_id).first()
    if not lesson:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài học để lưu ghi chú.")
    if not (req.content or "").strip():
        raise HTTPException(status_code=400, detail="Nội dung ghi chú không được để trống.")

    ts = max(0, req.timestamp_seconds or 0)
    note = VideoNote(
        user_id=current_user.id,
        lesson_id=req.lesson_id,
        timestamp_seconds=ts,
        content=req.content.strip(),
    )
    db.add(note)
    db.commit()
    db.refresh(note)

    note_payload = {
        "success": True,
        "id": note.id,
        "timestamp_seconds": note.timestamp_seconds,
        "timestamp": f"{note.timestamp_seconds // 60:02d}:{note.timestamp_seconds % 60:02d}",
        "content": note.content,
        "created_at": note.created_at.isoformat() if note.created_at else None,
    }
    event_hub.publish_user_sync(current_user.id, "NOTE_CREATED", note_payload)
    return note_payload


def _normalize_vi_search(text: str) -> str:
    s = unicodedata.normalize("NFD", str(text or "").strip().lower())
    s = "".join(ch for ch in s if unicodedata.category(ch) != "Mn")
    return s.replace("đ", "d")


def _search_system_courses(
    db: Session,
    query_text: str,
) -> tuple[List[Dict[str, Any]], List[Dict[str, Any]], List[str]]:
    """
    Truy vấn danh mục khóa học THỰC TẾ trong MySQL của hệ thống NexaLearn
    và xếp hạng các khóa học khớp nhất với câu hỏi tìm kiếm của người dùng.
    """
    rows = (
        db.query(Course)
        .filter(Course.is_published == True)  # noqa: E712
        .order_by(Course.id.desc())
        .limit(80)
        .all()
    )
    enroll_counts_rows = (
        db.query(Enrollment.course_id, func.count(Enrollment.id))
        .filter(Enrollment.status.in_(["ACTIVE", "COMPLETED"]))
        .group_by(Enrollment.course_id)
        .all()
    )
    enroll_map = {int(cid): int(cnt) for cid, cnt in enroll_counts_rows}

    all_courses: List[Dict[str, Any]] = []
    categories_set: List[str] = []
    seen_cats: set[str] = set()

    for c in rows:
        cat = (c.category or "Chưa phân loại").strip()
        if cat.lower() not in seen_cats:
            seen_cats.add(cat.lower())
            categories_set.append(cat)

        level_val = getattr(c.level, "value", c.level)
        instructor_name = c.instructor.full_name if c.instructor else "NexaLearn Academy"
        price_val = int(c.price or 0)
        is_free = bool(c.is_free or price_val <= 0)
        all_courses.append(
            {
                "id": int(c.id),
                "title": c.title,
                "category": cat,
                "level": str(level_val or "BEGINNER"),
                "price": price_val,
                "is_free": is_free,
                "price_label": "Miễn phí" if is_free else f"{price_val:,} ₫",
                "enrolled_count": enroll_map.get(int(c.id), 0),
                "partner": instructor_name,
                "description": (c.description or "").strip()[:220],
                "thumbnail": c.thumbnail_url
                or "https://images.unsplash.com/photo-1555066931-4365d14bab8c?w=400&auto=format&fit=crop&q=80",
                "route": f"/courses/{int(c.id)}",
            }
        )

    q_norm = _normalize_vi_search(query_text)
    stopwords = {
        "toi", "minh", "ban", "la", "gi", "co", "khong", "khoa", "hoc", "nao", "ve", "cho",
        "cua", "he", "thong", "nexalearn", "tim", "goi", "y", "muon", "nen", "bat", "dau",
        "tu", "dau", "voi", "va", "hay", "duoc", "nhung", "cac", "trong", "mot", "nhu", "the",
    }
    tokens = [t for t in re.split(r"[^a-z0-9+#/]+", q_norm) if len(t) >= 2 and t not in stopwords]

    scored: List[tuple[int, Dict[str, Any]]] = []
    for item in all_courses:
        hay_title = _normalize_vi_search(item["title"])
        hay_cat = _normalize_vi_search(item["category"])
        hay_desc = _normalize_vi_search(item["description"])
        score = 0
        for tok in tokens:
            if tok in hay_cat:
                score += 5
            if tok in hay_title:
                score += 4
            if tok in hay_desc:
                score += 1
        if score > 0:
            scored.append((score, item))

    scored.sort(key=lambda pair: (-pair[0], -pair[1]["enrolled_count"], -pair[1]["id"]))
    matched_courses = [item for _, item in scored[:5]]
    return all_courses, matched_courses, categories_set


@router.post("/coach/chat")
def ask_coursera_coach(
    req: AskCoachRequest,
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    """
    Nexa Copilot — Trợ lý AI chính thức của hệ thống NexaLearn.
    Mọi câu trả lời và tìm kiếm khóa học đều dựa trực tiếp trên dữ liệu thực trong MySQL của hệ thống.
    """
    if req.lesson_id and current_user is not None:
        _verify_lesson_enrollment(req.lesson_id, current_user, db)

    context = ""
    lesson_meta = ""
    if req.lesson_id:
        context = _get_lesson_context(db, req.lesson_id)
        lesson_obj = db.query(Lesson).filter(Lesson.id == req.lesson_id).first()
        if lesson_obj:
            module_obj = db.query(CourseModule).filter(CourseModule.id == lesson_obj.module_id).first()
            course_obj = db.query(Course).filter(Course.id == module_obj.course_id).first() if module_obj else None
            lesson_meta = (
                f"Khóa học đang mở: {course_obj.title if course_obj else 'NexaLearn'}\n"
                f"Bài học đang mở: {lesson_obj.title}\n"
            )

    all_courses, matched_courses, categories_list = _search_system_courses(db, req.question)
    course_by_id = {c["id"]: c for c in all_courses}

    approved_partners = (
        db.query(PartnerCourseProposal)
        .filter(PartnerCourseProposal.status == "APPROVED")
        .order_by(PartnerCourseProposal.id.desc())
        .limit(10)
        .all()
    )

    student_section = "Người dùng hiện chưa đăng nhập (Khách tham quan hệ thống NexaLearn)."
    if current_user is not None:
        my_enrollments = (
            db.query(Enrollment, Course)
            .join(Course, Enrollment.course_id == Course.id)
            .filter(Enrollment.user_id == current_user.id, Enrollment.status.in_(["ACTIVE", "COMPLETED"]))
            .all()
        )
        my_certs_count = (
            db.query(func.count(Certificate.id))
            .filter(Certificate.user_id == current_user.id)
            .scalar()
            or 0
        )
        profile = db.query(StudentProfile).filter(StudentProfile.user_id == current_user.id).first()
        enrolled_lines = [
            f"- {c.title} ({c.category or 'Khác'}, tiến độ {round(float(e.progress_percent or 0), 1)}%)"
            for e, c in my_enrollments
        ]
        student_section = (
            f"- Học viên đang đăng nhập: {current_user.full_name or current_user.email}\n"
            f"- Số chứng chỉ NexaLearn đã đạt: {int(my_certs_count)}\n"
            f"- Điểm kỹ năng AI: {float(profile.skill_score or 0) if profile else 0.0:.1f}% | Chuỗi học: {int(profile.learning_streak or 0) if profile else 0} ngày\n"
            f"- Khóa học đang theo học ({len(enrolled_lines)}):\n"
            + ("\n".join(enrolled_lines) if enrolled_lines else "  (Chưa đăng ký khóa học nào)")
        )

    catalog_lines = [
        f"[ID:{c['id']}] {c['title']} | Ngành: {c['category']} | Cấp độ: {c['level']} | Học phí: {c['price_label']} | Học viên: {c['enrolled_count']}"
        for c in all_courses[:45]
    ]
    partner_lines = [
        f"- {p.course_title} ({p.institution_name} • Ngành: {p.category} • DN liên kết: {p.enterprise_partners or 'Đang cập nhật'})"
        for p in approved_partners
    ]

    system_overview = (
        "TỔNG QUAN HỆ THỐNG HỌC TẬP NEXALEARN (DỮ LIỆU THỰC TẾ):\n"
        "- Các phân hệ chính đang hoạt động:\n"
        "  1. Khám phá & học khóa học đa ngành (/catalog, /my-courses) tích hợp Xưởng AI tạo khóa học mới khi chưa có khóa phù hợp.\n"
        "  2. Phòng học thông minh (/learn/:id) có Video, phụ đề song ngữ, Podcast AI, Flashcards, Ghi chú thời gian thực và Trợ giảng NexaLearn AI Coach.\n"
        "  3. Chứng chỉ hoàn thành khóa học NexaLearn có mã xác thực và QR tra cứu — cấp tự động khi hoàn thành đầy đủ bài học và vượt qua bài thi Quiz (/quiz/:id).\n"
        "  4. Code Sandbox (/sandbox) hỗ trợ chạy và chấm điểm trực tiếp C++20, Python 3, Java 21, Node.js.\n"
        "  5. Phòng Phỏng vấn AI đa ngành 4 giai đoạn khóa tuần tự (/mock-interview) có khung AI tạo bộ đề cho mọi ngành nghề.\n"
        "  6. Bằng cấp Đại học trực tuyến (/degrees) & Cổng Đối tác Trường học – Liên kết Doanh nghiệp (/partners).\n"
        "  7. Diễn đàn hỏi đáp (/forums), Trợ lý Khóa luận AI (/thesis-generator), Ví học viên VietQR SePay và App cài đặt Android/iOS (PWA).\n"
        f"- Các ngành học hiện có trong CSDL ({len(categories_list)} ngành): {', '.join(categories_list) if categories_list else 'Chưa có'}.\n"
        f"- Tổng số khóa học đang mở trong CSDL: {len(all_courses)} khóa.\n"
        "DANH SÁCH KHÓA HỌC CÓ THẬT TRONG HỆ THỐNG NEXALEARN:\n"
        + ("\n".join(catalog_lines) if catalog_lines else "(Hiện chưa có khóa học nào trong CSDL)")
        + (
            "\nCHƯƠNG TRÌNH LIÊN KẾT TRƯỜNG HỌC – DOANH NGHIỆP ĐÃ CÔNG BỐ:\n" + "\n".join(partner_lines)
            if partner_lines
            else ""
        )
    )

    system_prompt = (
        "Bạn là Nexa Copilot — Trợ lý AI chính thức của hệ thống học tập trực tuyến NexaLearn.\n"
        "QUY TẮC BẮT BUỘC:\n"
        "1. LUÔN xưng hô và hành động với tư cách Trợ lý AI chính thức của hệ thống NexaLearn. Luôn phản hồi bằng chính ngôn ngữ của người dùng (Tiếng Việt nếu người dùng hỏi bằng Tiếng Việt).\n"
        "2. Khi người dùng tìm kiếm, hỏi về khóa học, ngành học, học phí hay lộ trình: CHỈ ĐƯỢC trích dẫn và đề xuất các khóa học CÓ THẬT trong mục 'DANH SÁCH KHÓA HỌC CÓ THẬT TRONG HỆ THỐNG NEXALEARN' bên dưới. TUYỆT ĐỐI KHÔNG bịa tên khóa học bên ngoài hệ thống!\n"
        "3. Nếu hệ thống hiện chưa có khóa đúng chủ đề người dùng tìm, hãy nói trung thực rằng hiện CSDL NexaLearn chưa có khóa đó, liệt kê khóa gần nhất hiện có (nếu có), và hướng dẫn người dùng vào mục 'Khám phá Khóa học (/catalog)' để dùng AI tạo khóa học mới ngay.\n"
        "4. Khi trả lời về tính năng, chứng chỉ, phỏng vấn, sandbox, đối tác trường học... phải bám sát đúng các phân hệ thực tế của NexaLearn.\n"
        "5. Trả về DUY NHẤT JSON hợp lệ theo mẫu:\n"
        '{"answer": "<câu trả lời Tiếng Việt rõ ràng, có bullet point>", "recommended_course_ids": [<mảng tối đa 3 ID số nguyên của các khóa học CÓ THẬT trong danh sách phù hợp nhất, để [] nếu câu hỏi không tìm khóa học>], "suggested_questions": ["<gợi ý hỏi tiếp 1>", "<gợi ý hỏi tiếp 2>", "<gợi ý hỏi tiếp 3>"]}'
    )

    prompt_parts = [system_overview, f"THÔNG TIN NGƯỜI DÙNG:\n{student_section}"]
    if lesson_meta or context:
        prompt_parts.append(f"NGỮ CẢNH BÀI HỌC ĐANG MỞ:\n{lesson_meta}{context[:1800]}")
    if matched_courses:
        top_matches_str = "\n".join(
            f"- [ID:{c['id']}] {c['title']} ({c['category']}, {c['price_label']})"
            for c in matched_courses
        )
        prompt_parts.append(f"KHÓA HỌC KHỚP TỪ KHÓA TỪ CSDL:\n{top_matches_str}")
    prompt_parts.append(f"CÂU HỎI / YÊU CẦU TÌM KIẾM CỦA NGƯỜI DÙNG:\n{req.question}")

    prompt = "\n\n".join(prompt_parts)
    llm = LLMService(tier="fast")
    if llm.is_mock:
        raise HTTPException(status_code=503, detail="Trợ lý Nexa Copilot hiện chưa khả dụng (thiếu ANTHROPIC_API_KEY).")

    trimmed_history = (req.chat_history or [])[-6:] if req.chat_history else None
    raw_reply = llm.generate_content(
        prompt=prompt,
        system_instruction=system_prompt,
        tier="fast",
        db=db,
        chat_history=trimmed_history,
        user_id=current_user.id if current_user else None,
        feature="nexa_copilot_chat",
    )

    parsed = _extract_json_dict(raw_reply)
    recommended_courses: List[Dict[str, Any]] = []
    if parsed and isinstance(parsed.get("answer"), str):
        answer_text = parsed["answer"]
        raw_suggestions = parsed.get("suggested_questions")
        suggested_questions = (
            [str(q).strip() for q in raw_suggestions if str(q).strip()][:3]
            if isinstance(raw_suggestions, list)
            else []
        )
        raw_ids = parsed.get("recommended_course_ids")
        if isinstance(raw_ids, list):
            seen_rec: set[int] = set()
            for rid in raw_ids:
                try:
                    cid = int(rid)
                except (TypeError, ValueError):
                    continue
                if cid in course_by_id and cid not in seen_rec:
                    seen_rec.add(cid)
                    recommended_courses.append(course_by_id[cid])
                if len(recommended_courses) >= 3:
                    break
    else:
        answer_text = raw_reply
        suggested_questions = []

    if not recommended_courses and matched_courses:
        recommended_courses = matched_courses[:3]

    return {
        "question": req.question,
        "answer": answer_text,
        "recommended_courses": recommended_courses,
        "suggested_questions": suggested_questions,
        "system_stats": {
            "total_courses": len(all_courses),
            "categories": categories_list,
        },
    }

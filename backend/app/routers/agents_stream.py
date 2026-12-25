"""
Router AI Agent Real-Time SSE Streaming:
Phục vụ luồng phản hồi văn bản từng token (Streaming) và Generative UI
qua giao thức Server-Sent Events (SSE).
"""
import json
import logging
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.db.session import SessionLocal
from app.core.realtime import event_hub
from app.core.security import get_current_user
from app.models.course import Course, CourseModule, Lesson
from app.models.user import User
from app.models.video import VideoAsset, VideoSubtitle
from app.services.llm_service import LLMService
from app.services.summarizer_service import strip_lesson_metadata

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/agents", tags=["AI Agent Streaming"])


class StreamChatRequest(BaseModel):
    prompt: Optional[str] = None
    question: Optional[str] = None
    message: Optional[str] = None
    lesson_id: Optional[int] = None
    lesson_title: Optional[str] = None
    course_title: Optional[str] = None
    token_cost: Optional[int] = 5
    chat_history: Optional[List[Dict[str, str]]] = None


def _load_lesson_grounding(
    db: Session,
    lesson_id: Optional[int],
    fallback_course_title: Optional[str] = None,
    fallback_lesson_title: Optional[str] = None,
) -> Dict[str, Any]:
    """Tải đầy đủ ngữ cảnh bài học thực tế từ MySQL (Khóa học, Chương, Bài học, Phụ đề/Nội dung)."""
    ctx: Dict[str, Any] = {
        "lesson_id": lesson_id,
        "course_title": (fallback_course_title or "").strip(),
        "course_category": "",
        "course_level": "",
        "course_description": "",
        "module_title": "",
        "week_number": None,
        "lesson_title": (fallback_lesson_title or "").strip(),
        "lesson_type": "",
        "sibling_lessons": [],
        "lesson_content": "",
    }
    if not lesson_id:
        return ctx

    try:
        lesson = db.query(Lesson).filter(Lesson.id == lesson_id).first()
        if not lesson:
            return ctx

        ctx["lesson_title"] = (lesson.title or ctx["lesson_title"] or "").strip()
        lesson_type_val = getattr(lesson.lesson_type, "value", lesson.lesson_type)
        ctx["lesson_type"] = str(lesson_type_val or "VIDEO")

        module = (
            db.query(CourseModule).filter(CourseModule.id == lesson.module_id).first()
            if lesson.module_id
            else None
        )
        if module:
            ctx["module_title"] = (module.title or "").strip()
            ctx["week_number"] = module.week_number
            siblings = (
                db.query(Lesson.title)
                .filter(Lesson.module_id == module.id)
                .order_by(Lesson.lesson_order.asc(), Lesson.id.asc())
                .limit(12)
                .all()
            )
            ctx["sibling_lessons"] = [row[0] for row in siblings if row and row[0]]

            course = (
                db.query(Course).filter(Course.id == module.course_id).first()
                if module.course_id
                else None
            )
            if course:
                ctx["course_title"] = (course.title or ctx["course_title"] or "").strip()
                ctx["course_category"] = (course.category or "").strip()
                level_val = getattr(course.level, "value", course.level)
                ctx["course_level"] = str(level_val or "").strip()
                ctx["course_description"] = (course.description or "").strip()[:600]

        # Prioritize video subtitle transcript (vi first, then en, then any), then lesson.content
        transcript_parts: List[str] = []
        subs = (
            db.query(VideoSubtitle)
            .join(VideoAsset, VideoSubtitle.video_asset_id == VideoAsset.id)
            .filter(VideoAsset.lesson_id == lesson_id)
            .all()
        )
        preferred_sub = (
            next((s for s in subs if s.language_code == "vi" and s.full_transcript), None)
            or next((s for s in subs if s.language_code == "en" and s.full_transcript), None)
            or next((s for s in subs if s.full_transcript), None)
        )
        if preferred_sub and preferred_sub.full_transcript:
            cleaned_sub = strip_lesson_metadata(preferred_sub.full_transcript).strip()
            if cleaned_sub:
                transcript_parts.append(cleaned_sub)

        if lesson.content:
            cleaned_content = strip_lesson_metadata(lesson.content).strip()
            if cleaned_content and cleaned_content not in transcript_parts:
                transcript_parts.append(cleaned_content)

        combined_content = "\n\n".join(transcript_parts).strip()
        ctx["lesson_content"] = combined_content[:3200]
    except Exception as exc:
        logger.warning(f"[agents_stream] Failed to load lesson grounding for lesson_id={lesson_id}: {exc}")

    return ctx


def _build_coach_system_and_prompt(
    user_query: str,
    student_name: str,
    lesson_ctx: Dict[str, Any],
) -> tuple[str, str]:
    course_title = lesson_ctx.get("course_title") or "Khóa học trên NexaLearn"
    module_title = lesson_ctx.get("module_title") or ""
    week_number = lesson_ctx.get("week_number")
    lesson_title = lesson_ctx.get("lesson_title") or ""
    course_category = lesson_ctx.get("course_category") or ""
    course_level = lesson_ctx.get("course_level") or ""
    course_description = lesson_ctx.get("course_description") or ""
    sibling_lessons: List[str] = lesson_ctx.get("sibling_lessons") or []
    lesson_content = lesson_ctx.get("lesson_content") or ""

    context_lines: List[str] = []
    if student_name:
        context_lines.append(f"- Học viên đang trò chuyện: {student_name}")
    if course_title:
        context_lines.append(f"- Khóa học hiện tại: {course_title}")
    if course_category or course_level:
        meta_bits = [bit for bit in (course_category, course_level) if bit]
        context_lines.append(f"- Lĩnh vực / Trình độ: {' • '.join(meta_bits)}")
    if module_title:
        week_prefix = f"Tuần {week_number} - " if week_number else ""
        context_lines.append(f"- Chương / Học phần: {week_prefix}{module_title}")
    if lesson_title:
        context_lines.append(f"- Bài học đang mở: {lesson_title}")
    if sibling_lessons:
        context_lines.append(f"- Các bài học trong cùng chương: {', '.join(sibling_lessons[:8])}")
    if course_description:
        context_lines.append(f"- Mô tả khóa học: {course_description}")
    if lesson_content:
        context_lines.append(f"- Nội dung / Phụ đề bài giảng hiện tại:\n{lesson_content}")

    context_block = "\n".join(context_lines) if context_lines else "Chưa có dữ liệu bài học cụ thể."

    system_instruction = (
        "Bạn là NexaLearn AI Coach — Trợ giảng AI chính thức tích hợp trực tiếp trong phòng học của hệ thống NexaLearn.\n"
        "NHIỆM VỤ & PHONG CÁCH:\n"
        "1. Luôn xưng hô thân thiện, chuyên nghiệp với vai trò Trợ giảng AI của NexaLearn (ví dụ: 'Chào bạn! Mình là NexaLearn AI Coach — Trợ giảng AI của hệ thống NexaLearn').\n"
        "2. Luôn phát hiện và phản hồi bằng ĐÚNG ngôn ngữ của học viên. Nếu học viên hỏi bằng Tiếng Việt (hoặc khóa học bằng Tiếng Việt), BẮT BUỘC 100% trả lời bằng Tiếng Việt tự nhiên, ân cần và giàu tính sư phạm.\n"
        "3. Mọi câu trả lời phải bám sát NGỮ CẢNH BÀI HỌC HIỆN TẠI bên dưới (tên bài học, nội dung/phụ đề bài giảng, khóa học và chương học).\n"
        "4. Nếu học viên chỉ gửi lời chào ngắn (như 'hi', 'hello', 'chào', 'xin chào'...), hãy chào lại ngắn gọn bằng Tiếng Việt với vai trò Trợ giảng AI NexaLearn, nhắc đúng tên bài học họ đang học và gợi ý 2–3 câu hỏi thiết thực về chính bài học đó.\n"
        "5. Trình bày súc tích, rõ ràng bằng Tiếng Việt, có bullet point và ví dụ thực tế gắn với bài học (chỉ đưa code khi bài học thuộc mảng lập trình/kỹ thuật).\n"
        "6. Không bịa nội dung không liên quan đến chủ đề bài học; nếu học viên hỏi ngoài bài học, giải đáp ngắn gọn rồi gợi ý kết nối lại với bài đang học."
    )

    prompt = (
        "NGỮ CẢNH BÀI HỌC HIỆN TẠI TRÊN NEXALEARN:\n"
        f"{context_block}\n\n"
        f"TIN NHẮN / CÂU HỎI CỦA HỌC VIÊN:\n{user_query}\n\n"
        "Hãy trả lời trực tiếp cho học viên bằng Tiếng Việt trong vai trò NexaLearn AI Coach, dựa sát vào bài học hiện tại ở trên."
    )
    return system_instruction, prompt


@router.post("/chat/stream")
async def stream_agent_chat(
    req: StreamChatRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
):
    """
    Stream phản hồi AI Agent chuẩn Server-Sent Events (SSE) theo RFC 8895.
    Dùng DB session riêng trong async generator và chỉ khấu trừ token/ví
    SAU KHI stream bắt đầu trả về token thực từ AI (không bao giờ trừ tiền khi lỗi).
    """
    user_query = req.prompt or req.question or req.message or "Xin chào AI Coach!"
    token_cost = max(1, int(req.token_cost or 5))
    user_id = current_user.id
    student_name = (getattr(current_user, "full_name", None) or getattr(current_user, "email", "") or "").strip()

    current_tokens = int(getattr(current_user, "ai_tokens", 0) or 0)
    current_balance = int(getattr(current_user, "wallet_balance", 0) or 0)

    if current_tokens < token_cost and current_balance < (token_cost * 100):
        async def insufficient_fund_generator():
            err_msg = json.dumps({
                "error": "INSUFFICIENT_FUNDS",
                "text": (
                    f"⚠️ Số dư AI Token ({current_tokens}) và Số dư Ví ({current_balance:,} ₫) "
                    f"của bạn không đủ để gọi Trợ lý AI (Cần {token_cost} Tokens ~ {token_cost * 100:,} ₫). "
                    "Vui lòng nạp thêm tiền vào ví tại mục Hồ Sơ Học Viên."
                ),
                "remaining_tokens": current_tokens,
                "wallet_balance": current_balance,
            }, ensure_ascii=False)
            yield f"data: {err_msg}\n\n"
            yield "data: [DONE]\n\n"

        return StreamingResponse(
            insufficient_fund_generator(),
            media_type="text/event-stream",
            headers={"Cache-Control": "no-cache", "Connection": "keep-alive"},
        )

    async def sse_event_generator():
        stream_db = SessionLocal()
        charged = False
        try:
            lesson_ctx = _load_lesson_grounding(
                db=stream_db,
                lesson_id=req.lesson_id,
                fallback_course_title=req.course_title,
                fallback_lesson_title=req.lesson_title,
            )
            system_instruction, grounded_prompt = _build_coach_system_and_prompt(
                user_query=user_query,
                student_name=student_name,
                lesson_ctx=lesson_ctx,
            )
            trimmed_history = (req.chat_history or [])[-6:] if req.chat_history else None

            llm = LLMService(tier="fast")
            async for chunk_text in llm.astream_content(
                prompt=grounded_prompt,
                system_instruction=system_instruction,
                tier="fast",
                db=stream_db,
                task_id=None,
                chat_history=trimmed_history,
                user_id=user_id,
                feature="ai_stream_chat",
                raise_on_error=True,
            ):
                if await request.is_disconnected():
                    break
                if not chunk_text:
                    continue

                if not charged:
                    db_user = stream_db.query(User).filter(User.id == user_id).first()
                    if not db_user:
                        err_payload = json.dumps({
                            "error": "USER_NOT_FOUND",
                            "degraded": True,
                            "text": "",
                            "message": "Không tìm thấy tài khoản người dùng để xác thực phiên AI.",
                        }, ensure_ascii=False)
                        yield f"data: {err_payload}\n\n"
                        break

                    tok_now = int(getattr(db_user, "ai_tokens", 0) or 0)
                    bal_now = int(getattr(db_user, "wallet_balance", 0) or 0)
                    token_deducted = 0
                    wallet_deducted = 0

                    if tok_now >= token_cost:
                        db_user.ai_tokens = tok_now - token_cost
                        token_deducted = token_cost
                    elif bal_now >= (token_cost * 100):
                        wallet_charge = token_cost * 100
                        db_user.wallet_balance = bal_now - wallet_charge
                        wallet_deducted = wallet_charge
                        token_deducted = token_cost
                    else:
                        err_payload = json.dumps({
                            "error": "INSUFFICIENT_FUNDS",
                            "text": "Số dư AI Token / Ví không đủ.",
                            "remaining_tokens": tok_now,
                            "wallet_balance": bal_now,
                        }, ensure_ascii=False)
                        yield f"data: {err_payload}\n\n"
                        break

                    stream_db.commit()
                    stream_db.refresh(db_user)
                    charged = True

                    event_hub.publish_user_sync(
                        user_id,
                        "WALLET_UPDATED",
                        {
                            "user_id": user_id,
                            "ai_tokens": db_user.ai_tokens,
                            "wallet_balance": db_user.wallet_balance,
                            "delta_tokens": -token_deducted,
                            "delta_vnd": -wallet_deducted,
                            "tx_type": "AI_QUERY",
                        },
                    )

                    initial_meta = json.dumps({
                        "token_deducted": token_deducted,
                        "wallet_deducted": wallet_deducted,
                        "remaining_tokens": db_user.ai_tokens,
                        "wallet_balance": db_user.wallet_balance,
                        "text": "",
                    }, ensure_ascii=False)
                    yield f"data: {initial_meta}\n\n"

                event_payload = json.dumps({"text": chunk_text}, ensure_ascii=False)
                yield f"data: {event_payload}\n\n"

            if llm.last_usage:
                telemetry_payload = json.dumps(
                    {"finops_telemetry": llm.last_usage, "text": ""},
                    ensure_ascii=False,
                )
                yield f"data: {telemetry_payload}\n\n"
        except Exception as exc:
            logger.warning(f"[agents_stream] AI stream failed for user_id={user_id}: {exc}")
            try:
                stream_db.rollback()
            except Exception:
                pass
            err_payload = json.dumps({
                "error": "AI_SERVICE_UNAVAILABLE",
                "degraded": True,
                "charged": charged,
                "text": "",
                "message": f"Dịch vụ AI tạm thời gián đoạn ({exc}). Bạn không bị trừ Token cho yêu cầu thất bại này."
                if not charged
                else f"Luồng AI bị gián đoạn giữa chừng ({exc}).",
            }, ensure_ascii=False)
            yield f"data: {err_payload}\n\n"
        finally:
            try:
                stream_db.close()
            except Exception:
                pass

        yield "data: [DONE]\n\n"

    return StreamingResponse(
        sse_event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )

"""
Router quản lý Bài tập trắc nghiệm (Quizzes), Nộp bài, Chấm điểm, Giám sát thi (Proctoring)
và Tải chứng chỉ (Certificate Download).
"""
from datetime import datetime, timezone
import json
import logging
import os
import re
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.realtime import event_hub
from app.core.plans import is_user_vip_active
from app.core.security import get_current_user
from app.db.session import get_db
from app.models.assessment import Certificate, Quiz, QuizQuestion, QuizSubmission
from app.models.audit_log import AuditLog
from app.models.course import Course, CourseModule, Enrollment, Lesson, LessonType
from app.models.user import User, UserRole
from app.services.course_service import CourseService
from app.services.llm_service import LLMService
from app.services.n8n_ai_bridge import trigger_n8n_claude

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/quizzes", tags=["Quizzes"])


class AnswerItem(BaseModel):
    question_id: int
    selected_option_index: int


class QuizSubmitRequest(BaseModel):
    answers: List[AnswerItem]


class ProctorLogRequest(BaseModel):
    warning_type: str = "TAB_SWITCH"
    details: Optional[str] = None
    image_base64: Optional[str] = None
    image_media_type: Optional[str] = "image/jpeg"


def _quiz_by_id(quiz_id: int, db: Session) -> Quiz:
    quiz = db.get(Quiz, quiz_id)
    if quiz is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài kiểm tra.")
    return quiz


def _verify_quiz_enrollment(quiz: Quiz, user: User, db: Session) -> Course:
    course = (
        db.query(Course).join(CourseModule, CourseModule.course_id == Course.id)
        .join(Lesson, Lesson.module_id == CourseModule.id)
        .filter(Lesson.id == quiz.lesson_id, Lesson.lesson_type == LessonType.QUIZ).first()
    )
    if course is None:
        raise HTTPException(status_code=404, detail="Bài kiểm tra chưa được gắn với bài học hợp lệ.")
    if user.role == UserRole.ADMIN or course.instructor_id == user.id:
        return course

    enrollment = db.query(Enrollment.id).filter(
        Enrollment.user_id == user.id, Enrollment.course_id == course.id,
        Enrollment.status.in_(["ACTIVE", "COMPLETED"]),
    ).first()
    if not enrollment and not (course.is_free or is_user_vip_active(user)):
        raise HTTPException(status_code=403, detail="Bạn cần ghi danh khóa học trước khi làm bài kiểm tra.")
    return course


@router.get("/by-lesson/{lesson_id}")
def get_quiz_for_lesson(
    lesson_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    quiz = db.query(Quiz).filter(Quiz.lesson_id == lesson_id).order_by(Quiz.id).first()
    if quiz is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy bài kiểm tra cho bài học này.")
    return _quiz_details(quiz, current_user, db)


@router.get("/{quiz_id}")
def get_quiz_detail(
    quiz_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return _quiz_details(_quiz_by_id(quiz_id, db), current_user, db)


def _quiz_details(quiz: Quiz, current_user: User, db: Session):
    course = _verify_quiz_enrollment(quiz, current_user, db)
    questions = db.query(QuizQuestion).filter(QuizQuestion.quiz_id == quiz.id).all()
    is_staff = current_user.role == UserRole.ADMIN or course.instructor_id == current_user.id

    question_list = []
    for q in questions:
        raw_options = q.options
        if isinstance(raw_options, str):
            try:
                raw_options = json.loads(raw_options)
            except Exception:
                raw_options = []
        if not isinstance(raw_options, list):
            raw_options = []

        item = {
            "id": q.id,
            "question": q.question_text,
            "question_text": q.question_text,
            "options": raw_options,
        }
        if is_staff:
            item["correct_option_index"] = q.correct_option_index
            item["explanation"] = q.explanation
        question_list.append(item)

    return {
        "id": quiz.id,
        "title": quiz.title,
        "passing_score_percent": max(80, quiz.passing_score_percent or 80),
        "course_id": course.id,
        "lesson_id": quiz.lesson_id,
        "total_questions": len(questions),
        "questions": question_list,
    }


@router.post("/{quiz_id}/submit")
def submit_quiz(
    quiz_id: int,
    req: QuizSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Nộp bài làm trắc nghiệm (chống trùng lặp question_id), chấm điểm và cấp chứng chỉ nếu đủ điều kiện.
    """
    quiz = _quiz_by_id(quiz_id, db)
    course = _verify_quiz_enrollment(quiz, current_user, db)
    questions = db.query(QuizQuestion).filter(QuizQuestion.quiz_id == quiz.id).all()
    if not questions:
        raise HTTPException(status_code=400, detail="Bài kiểm tra chưa có câu hỏi")

    question_map = {question.id: question for question in questions}
    correct_map = {q.id: (q.correct_option_index, q.explanation) for q in questions}
    dedup_answers: Dict[int, int] = {}
    for item in req.answers:
        question = question_map.get(item.question_id)
        if question is None or item.question_id in dedup_answers:
            raise HTTPException(status_code=422, detail="Câu hỏi không thuộc đề thi hoặc bị gửi trùng.")
        options = question.options
        if isinstance(options, str):
            try:
                options = json.loads(options)
            except ValueError:
                options = []
        if not isinstance(options, list) or not 0 <= item.selected_option_index < len(options):
            raise HTTPException(status_code=422, detail="Lựa chọn cho câu hỏi không hợp lệ.")
        dedup_answers[item.question_id] = item.selected_option_index

    correct_count = 0
    feedback_list = []

    for q_id, selected in dedup_answers.items():
        if q_id in correct_map:
            correct_index, explanation = correct_map[q_id]
            is_correct = selected == correct_index
            if is_correct:
                correct_count += 1
            feedback_list.append({
                "question_id": q_id,
                "selected_option_index": selected,
                "correct_option_index": correct_index,
                "is_correct": is_correct,
                "explanation": explanation or "Giải thích chi tiết của giảng viên.",
            })

    total_q = len(questions)
    score_percent = round((correct_count / total_q) * 100, 2)
    passing_score = max(80, quiz.passing_score_percent or 80)
    is_passed = score_percent >= passing_score
    db.query(User.id).filter(User.id == current_user.id).with_for_update().one()
    already_passed = db.query(QuizSubmission.id).filter(
        QuizSubmission.user_id == current_user.id, QuizSubmission.quiz_id == quiz.id,
        QuizSubmission.is_passed.is_(True),
    ).with_for_update().first()
    if course.is_free or is_user_vip_active(current_user):
        CourseService.ensure_enrollment(db, current_user.id, course.id, commit=False)

    submission = QuizSubmission(
        quiz_id=quiz.id, user_id=current_user.id, score_percent=score_percent, is_passed=is_passed,
    )
    db.add(submission)
    db.commit()
    db.refresh(submission)

    issued_cert = None
    sync_res = None
    if is_passed and not already_passed:
        sync_res = CourseService.sync_enrollment_and_rewards(
            db=db, user_id=current_user.id, course_id=course.id, activity_type="QUIZ_PASS",
            lesson_id=quiz.lesson_id, score=score_percent,
            metadata_json={"quiz_id": quiz.id, "quiz_title": quiz.title},
        )
        issued_cert = (sync_res or {}).get("certificate")
    elif is_passed:
        issued_cert = CourseService.issue_certificate_if_eligible(db, current_user.id, course.id)

    event_hub.publish_user_sync(
        current_user.id,
        "QUIZ_SUBMITTED",
        {
            "quiz_id": quiz.id,
            "quiz_title": quiz.title,
            "score_percent": float(score_percent),
            "is_passed": is_passed,
            "certificate_issued": bool(issued_cert),
            "submission_id": submission.id,
        },
    )

    return {
        "submission_id": submission.id,
        "score_percent": float(score_percent),
        "passing_score_percent": passing_score,
        "is_passed": is_passed,
        "correct_answers": correct_count,
        "total_questions": total_q,
        "feedback": feedback_list,
        "course_progress": sync_res.get("progress") if sync_res else None,
        "learning_streak": sync_res.get("learning_streak") if sync_res else None,
        "certificate_issued": (
            {
                "certificate_id": issued_cert.id,
                "certificate_code": issued_cert.certificate_code,
                "pdf_url": f"/api/v1/quizzes/certificate/{issued_cert.id}/download",
            }
            if issued_cert
            else None
        ),
    }


def _parse_proctor_json(raw_text: str) -> Optional[Dict[str, Any]]:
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


@router.post("/{quiz_id}/proctor-log")
def log_proctor_event(
    quiz_id: int,
    req: ProctorLogRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    Ghi nhận và xác thực cảnh báo AI Proctoring.
    Kiểm tra quiz_id tồn tại (404 nếu thiếu) và trả về verdict='UNVERIFIED' khi AI Vision degraded.
    """
    quiz = _quiz_by_id(quiz_id, db)
    _verify_quiz_enrollment(quiz, current_user, db)
    _verify_quiz_enrollment(quiz, current_user, db)

    verdict = "WARNING"
    violation_detected = True
    confidence = 0.90
    details_text = req.details or f"Phát hiện cảnh báo giám sát: {req.warning_type}"
    vision_source = "client_event"
    degraded = False

    warning_upper = (req.warning_type or "").upper()
    requires_vision_check = warning_upper in ("PERIODIC_CHECK", "CAMERA_TEST", "CONNECTION_CHECK", "PASS")

    if req.image_base64:
        vision_data: Optional[Dict[str, Any]] = None
        media_type = req.image_media_type or "image/jpeg"

        # 1. Gọi n8n Claude Master Hub (`proctor_vision`)
        n8n_res = trigger_n8n_claude(
            "proctor_vision",
            {
                "image_base64": req.image_base64,
                "image_media_type": media_type,
                "quiz_id": quiz_id,
                "warning_type": req.warning_type,
                "details": req.details or "",
            },
            user_id=current_user.id,
            db=db,
        )
        if n8n_res.get("success") and not n8n_res.get("fallback_needed"):
            data = n8n_res.get("data")
            if isinstance(data, dict) and ("verdict" in data or "violation_detected" in data):
                vision_data = data
                vision_source = "n8n_proctor_vision"

        # 2. Fallback sang LLMService(tier="fast") Vision
        if vision_data is None:
            llm = LLMService(tier="fast")
            if not llm.is_mock:
                prompt = (
                    f"Phân tích khung hình webcam giám sát thi trực tuyến (quiz_id={quiz_id}, "
                    f"cảnh báo từ client='{req.warning_type}', chi tiết='{req.details or ''}').\n"
                    "Kiểm tra 4 hành vi: nhiều người trong khung hình (multiple_people), "
                    "sử dụng điện thoại (phone_usage), quay mặt/nhìn ra ngoài (looking_away), "
                    "hoặc vắng mặt thí sinh (missing_person).\n"
                    "Trả về DUY NHẤT JSON hợp lệ:\n"
                    "{\n"
                    '  "verdict": "PASS" | "WARNING" | "VIOLATION",\n'
                    '  "violation_detected": true | false,\n'
                    '  "violation_type": "<string>",\n'
                    '  "confidence": <số thực từ 0.0 đến 1.0>,\n'
                    '  "details": "<Mô tả ngắn gọn bằng tiếng Việt>"\n'
                    "}"
                )
                try:
                    raw_vision = llm.generate_content(
                        prompt=prompt,
                        system_instruction="You are NexaLearn Exam Proctor Vision AI. Return ONLY valid JSON.",
                        tier="fast",
                        image_base64=req.image_base64,
                        image_media_type=media_type,
                        db=db,
                        max_tokens=512,
                        temperature=0.1,
                    )
                    parsed_vision = _parse_proctor_json(raw_vision)
                    if parsed_vision and parsed_vision.get("verdict") != "UNVERIFIED":
                        vision_data = parsed_vision
                        vision_source = "anthropic_vision"
                except Exception as exc:
                    logger.warning(f"[Proctor] Vision fallback error: {exc}")

        if vision_data is not None:
            verdict = str(
                vision_data.get("verdict") or ("VIOLATION" if vision_data.get("violation_detected") else "PASS")
            ).upper()
            violation_detected = bool(vision_data.get("violation_detected", verdict != "PASS"))
            try:
                confidence = round(min(1.0, max(0.0, float(vision_data.get("confidence", 0.85)))), 3)
            except (TypeError, ValueError):
                confidence = 0.85
            details_text = str(vision_data.get("details") or details_text)
        else:
            # Không tự động trả về PASS khi AI Vision degraded
            degraded = True
            vision_source = "vision_degraded"
            verdict = "UNVERIFIED"
            violation_detected = any(k in warning_upper for k in ("MULTI", "DEVTOOLS", "TAB", "FULLSCREEN"))
            confidence = 0.0
            details_text = (
                req.details
                or "Hệ thống AI Proctor Vision hiện không khả dụng; khung hình chưa được xác thực."
            )
    else:
        if requires_vision_check:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Yêu cầu cung cấp hình ảnh webcam (image_base64) để xác thực AI Proctor Vision.",
            )
        verdict = (
            "VIOLATION"
            if any(k in warning_upper for k in ("MULTI", "DEVTOOLS", "TAB", "FULLSCREEN"))
            else "WARNING"
        )
        violation_detected = True
        confidence = 1.0

    # Ghi nhật ký vào bảng AuditLog
    try:
        audit = AuditLog(
            user_id=current_user.id,
            action=f"PROCTOR_{verdict}",
            details={
                "quiz_id": quiz_id,
                "warning_type": req.warning_type,
                "verdict": verdict,
                "violation_detected": violation_detected,
                "confidence": confidence,
                "degraded": degraded,
                "details": details_text,
                "has_image": bool(req.image_base64),
                "source": vision_source,
            },
        )
        db.add(audit)
        db.commit()
    except Exception as exc:
        logger.warning(f"[Proctor] Failed to commit AuditLog: {exc}")
        try:
            db.rollback()
        except Exception:
            pass

    event_hub.publish_admins_sync(
        "ADMIN_SECURITY_ALERT",
        {
            "quiz_id": quiz_id,
            "quiz_title": quiz.title,
            "user_id": current_user.id,
            "user_email": current_user.email,
            "user_name": current_user.full_name,
            "warning_type": req.warning_type,
            "verdict": verdict,
            "violation_detected": violation_detected,
            "confidence": confidence,
            "degraded": degraded,
            "details": details_text,
            "source": vision_source,
            "created_at": datetime.now(timezone.utc).isoformat(),
        },
    )

    return {
        "status": "LOGGED",
        "verdict": verdict,
        "degraded": degraded,
        "violation_detected": violation_detected,
        "confidence": confidence,
        "details": details_text,
        "success": True,
        "quiz_id": quiz_id,
        "user_id": current_user.id,
        "warning_type": req.warning_type,
        "message": details_text,
    }


@router.get("/certificate/{cert_id}/download")
def download_certificate(
    cert_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Tải file PDF chứng chỉ hoàn thành khóa học (kiểm tra quyền sở hữu và trả 404 nếu thiếu)."""
    cert = db.query(Certificate).filter(Certificate.id == cert_id).first()
    if not cert:
        raise HTTPException(status_code=404, detail="Không tìm thấy chứng chỉ.")

    role_val = getattr(current_user, "role", None)
    role_upper = str(role_val.value if hasattr(role_val, "value") else role_val).upper()
    course = db.get(Course, cert.course_id)
    is_course_instructor = course is not None and course.instructor_id == current_user.id
    if cert.user_id != current_user.id and role_upper != "ADMIN" and not is_course_instructor:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Bạn không có quyền tải chứng chỉ này.",
        )

    resolved_path: Optional[str] = None
    if cert.pdf_file_path and os.path.isfile(cert.pdf_file_path):
        resolved_path = cert.pdf_file_path
    elif cert.pdf_file_path:
        backend_root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        fallback_path = os.path.join(
            backend_root, "storage", "certificates", os.path.basename(cert.pdf_file_path)
        )
        if os.path.isfile(fallback_path):
            resolved_path = fallback_path

    if not resolved_path:
        raise HTTPException(status_code=404, detail="Tệp PDF chứng chỉ không tồn tại trên máy chủ.")

    return FileResponse(
        resolved_path,
        filename=f"Certificate_{cert.certificate_code}.pdf",
        media_type="application/pdf",
    )


@router.get("/certificates/verify/{code}")
def verify_certificate(code: str, db: Session = Depends(get_db)):
    cert = db.query(Certificate).filter(Certificate.certificate_code == code.upper()).first()
    if cert is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy chứng chỉ.")
    user = db.get(User, cert.user_id)
    course = db.get(Course, cert.course_id)
    if user is None or course is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy hồ sơ chứng chỉ.")
    return {"code": cert.certificate_code, "student_name": user.full_name,
            "course_title": course.title, "issued_at": cert.issued_at}

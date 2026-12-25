"""
Auth Router: Đăng ký, đăng nhập, refresh token, hồ sơ học viên và đổi mật khẩu (JWT Authentication).
Hỗ trợ cả form-data OAuth2 chuẩn và JSON payload, kèm endpoint refresh token.
"""
import anyio
import base64
import hashlib
import hmac
import httpx
import io
import json
import logging
import os
import random
import secrets
import time
import uuid
import re
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from typing import Any, Dict, List, Optional
from urllib.parse import urlencode
from fastapi import APIRouter, Depends, File, HTTPException, Query, Request, UploadFile, status
from fastapi.responses import RedirectResponse
from PIL import Image, ImageOps
from pydantic import BaseModel, EmailStr, Field, TypeAdapter, ValidationError, field_validator
import pyotp
from html import escape
from jose import JWTError, jwt
from sqlalchemy import desc, func, text
from sqlalchemy.orm import Session

logger = logging.getLogger(__name__)

from app.core.config import settings
from app.core.plans import MEMBERSHIP_PLANS, is_user_vip_active
from app.core.realtime import event_hub, record_and_push_notification
from app.core.security import (
    ALGORITHM,
    create_access_token,
    create_refresh_token,
    decode_refresh_token,
    get_current_user,
    get_optional_current_user,
    get_password_hash,
    needs_rehash,
    verify_password,
)
from app.db.session import get_db
from app.models.assessment import Certificate, Quiz
from app.models.audit_log import AuditLog
from app.models.course import Course, CourseModule, Enrollment, Lesson
from app.models.payment import Order, OrderStatus
from app.models.platform_sync import LearningActivityEvent
from app.models.user import StudentProfile, User, UserRole
from app.models.video import VideoProgress
from app.services.course_service import CourseService
from app.services.email_service import EmailService

router = APIRouter(prefix="/api/v1/auth", tags=["Identity & Access"])

MAX_AVATAR_BYTES = 5 * 1024 * 1024  # 5 MB (đồng bộ với UI tải ảnh tối đa 5MB)
_EMAIL_ADAPTER = TypeAdapter(EmailStr)
_AVATAR_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))),
    "storage",
    "avatars",
)


def _detect_image_extension(data: bytes) -> Optional[str]:
    """Validate uploaded image magic bytes and return canonical file extension."""
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if data.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    if data.startswith((b"GIF87a", b"GIF89a")):
        return ".gif"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    return None


def _process_avatar_image(contents: bytes) -> str:
    """
    Tối ưu hóa và chuyển đổi ảnh đại diện thành chuỗi Data URL WebP nhỏ gọn (~10-25KB)
    lưu trực tiếp trong MySQL để đảm bảo không bao giờ bị mất khi container khởi động lại.
    """
    try:
        img = Image.open(io.BytesIO(contents))
        img = ImageOps.exif_transpose(img)
        if getattr(img, "is_animated", False):
            img.seek(0)
        if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
            img = img.convert("RGBA")
            target_format = "WEBP"
            mime_type = "image/webp"
        else:
            img = img.convert("RGB")
            target_format = "WEBP"
            mime_type = "image/webp"

        width, height = img.size
        min_dim = min(width, height)
        left = (width - min_dim) // 2
        top = (height - min_dim) // 2
        img = img.crop((left, top, left + min_dim, top + min_dim))
        img = img.resize((256, 256), Image.Resampling.LANCZOS)

        buf = io.BytesIO()
        img.save(buf, format=target_format, quality=85, method=4)
        encoded = base64.b64encode(buf.getvalue()).decode("utf-8")
        return f"data:{mime_type};base64,{encoded}"
    except Exception as exc:
        logger.warning(f"[Avatar Optimizer] Lỗi khi nén ảnh đại diện: {exc}")
        detected_ext = _detect_image_extension(contents) or ".jpg"
        mime = "image/png" if detected_ext == ".png" else "image/jpeg"
        encoded = base64.b64encode(contents).decode("utf-8")
        return f"data:{mime};base64,{encoded}"


class RegisterRequest(BaseModel):
    email: str = Field(..., description="Email học viên")
    password: str = Field(..., min_length=12, max_length=128, description="Mật khẩu từ 12 đến 128 ký tự")
    full_name: str = Field(..., min_length=2, description="Họ và tên")

    @field_validator("email")
    @classmethod
    def validate_email_format(cls, v: str) -> str:
        v = (v or "").strip().lower()
        if not re.match(r"^[\w\.\+\-]+@[a-zA-Z0-9\-]+(\.[a-zA-Z0-9\-]+)+$", v):
            raise ValueError("Vui lòng nhập địa chỉ email hợp lệ (ví dụ: student@nexalearn.dev hoặc email trường học).")
        return v


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user_id: int
    email: str
    role: str


class RefreshTokenRequest(BaseModel):
    refresh_token: Optional[str] = None


class UserProfileResponse(BaseModel):
    id: int
    email: str
    full_name: str
    role: str
    daily_quota: int
    used_quota: int
    is_active: bool
    totp_enabled: bool = False
    timezone: str = "Asia/Ho_Chi_Minh"
    sound_enabled: bool = True
    linked_accounts_json: Optional[Any] = None
    created_at: datetime

    class Config:
        from_attributes = True


@router.post("/register", response_model=UserProfileResponse, status_code=status.HTTP_201_CREATED)
def register(request: RegisterRequest, db: Session = Depends(get_db)):
    """Đăng ký tài khoản mới vào hệ thống."""
    normalized_email = request.email.strip().lower()
    existing = db.query(User).filter(func.lower(User.email) == normalized_email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Email '{normalized_email}' đã được đăng ký trên hệ thống.",
        )

    is_development = settings.ENVIRONMENT.strip().lower() == "development"
    first_dev_user = is_development and db.query(User).count() == 0
    role = UserRole.ADMIN if first_dev_user else UserRole.STUDENT

    user = User(
        email=normalized_email,
        hashed_password=get_password_hash(request.password),
        full_name=request.full_name.strip(),
        role=role,
        daily_quota=50 if role == UserRole.ADMIN else 20,
        wallet_balance=0,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    return user


@router.post("/login", response_model=TokenResponse)
async def login(request: Request, db: Session = Depends(get_db)):
    """
    Đăng nhập linh hoạt: Chấp nhận cả application/x-www-form-urlencoded (OAuth2)
    lẫn application/json ({ username/email, password, totp_code }).
    """
    content_type = request.headers.get("content-type", "")
    username = ""
    password = ""
    totp_code = ""

    if "application/json" in content_type:
        try:
            body = await request.json()
            username = (body.get("username") or body.get("email") or "").strip()
            password = body.get("password") or ""
            totp_code = str(body.get("totp_code") or body.get("otp") or "").strip()
        except Exception:
            raise HTTPException(status_code=400, detail="JSON payload không hợp lệ.")
    else:
        try:
            form = await request.form()
            username = str(form.get("username") or form.get("email") or "").strip()
            password = str(form.get("password") or "")
            totp_code = str(form.get("totp_code") or form.get("otp") or "").strip()
        except Exception:
            raise HTTPException(status_code=400, detail="Form data không hợp lệ.")

    if not username or not password:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Tài khoản (email/username) và mật khẩu là bắt buộc.",
        )

    user = db.query(User).filter(func.lower(User.email) == username.lower()).first()

    if not user or not verify_password(password, user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Email hoặc mật khẩu không chính xác.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Tài khoản của bạn đã bị vô hiệu hóa bởi Quản trị viên.",
        )

    if getattr(user, "totp_enabled", False):
        clean_code = totp_code.replace(" ", "")
        if not clean_code:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="2FA_REQUIRED",
            )
        if not user.totp_secret or not pyotp.TOTP(user.totp_secret).verify(clean_code, valid_window=1):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="INVALID_2FA_CODE",
            )

    if needs_rehash(user.hashed_password):
        user.hashed_password = get_password_hash(password)
        db.commit()

    claims = {"sub": str(user.id), "email": user.email, "role": user.role.value, "sv": user.auth_session_version}
    access_tok = create_access_token(data=claims)
    refresh_tok = create_refresh_token(data=claims)

    return TokenResponse(
        access_token=access_tok,
        refresh_token=refresh_tok,
        token_type="bearer",
        user_id=user.id,
        email=user.email,
        role=user.role.value,
    )


@router.post("/refresh", response_model=TokenResponse)
def refresh_token(req: RefreshTokenRequest, db: Session = Depends(get_db)):
    """Làm mới Access Token bằng Refresh Token hợp lệ."""
    if not req.refresh_token or not req.refresh_token.strip():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="refresh_token là bắt buộc.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    payload = decode_refresh_token(req.refresh_token.strip())
    user_id = int(payload["sub"])

    user = db.query(User).filter(User.id == user_id, User.is_active == True).first()
    if not user or payload.get("sv", 0) != user.auth_session_version:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Tài khoản không tồn tại hoặc đã bị khóa.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    claims = {"sub": str(user.id), "email": user.email, "role": user.role.value, "sv": user.auth_session_version}
    new_access_token = create_access_token(data=claims)
    new_refresh_token = create_refresh_token(data=claims)
    return TokenResponse(
        access_token=new_access_token,
        refresh_token=new_refresh_token,
        token_type="bearer",
        user_id=user.id,
        email=user.email,
        role=user.role.value,
    )


class UpdateProfileRequest(BaseModel):
    full_name: Optional[str] = None
    email: Optional[str] = None
    avatar_url: Optional[str] = None
    headline: Optional[str] = None
    learning_track: Optional[str] = None
    organization: Optional[str] = None
    experience_level: Optional[str] = None
    phone: Optional[str] = None
    zalo_phone: Optional[str] = None
    zalo_linked: Optional[bool] = None
    backup_email: Optional[str] = None
    address: Optional[str] = None
    github: Optional[str] = None
    linkedin: Optional[str] = None
    portfolio: Optional[str] = None
    skills: Optional[List[str]] = None
    projects: Optional[List[Dict[str, Any]]] = None
    radar_skills: Optional[List[Dict[str, Any]]] = None
    learning_rhythm: Optional[List[Dict[str, Any]]] = None
    notify_zalo: Optional[bool] = None
    notify_email: Optional[bool] = None
    notify_exam_schedule: Optional[bool] = None


def _compute_file_sha256(file_path: str, fallback_seed: str) -> str:
    if file_path and os.path.isfile(file_path):
        try:
            h = hashlib.sha256()
            with open(file_path, "rb") as f:
                for chunk in iter(lambda: f.read(65536), b""):
                    h.update(chunk)
            return h.hexdigest()
        except OSError:
            pass
    return hashlib.sha256(fallback_seed.encode("utf-8")).hexdigest()


def _build_full_profile(user: User, db: Session) -> dict:
    profile = db.query(StudentProfile).filter(StudentProfile.user_id == user.id).first()
    if not profile:
        profile = StudentProfile(
            user_id=user.id,
            learner_id=f"LRN-{user.id:06d}",
            headline="",
            learning_track="",
            organization="",
            experience_level="",
            skill_score=0.0,
            learning_streak=0,
            phone="",
            zalo_phone="",
            zalo_linked=False,
            backup_email="",
            address="",
            github="",
            linkedin="",
            portfolio="",
            skills=[],
            projects=[],
            radar_skills=[],
            learning_rhythm=[],
            notify_zalo=False,
            notify_email=True,
            notify_exam_schedule=True,
        )
        db.add(profile)
        db.commit()
        db.refresh(profile)

    user_role_val = user.role.value if hasattr(user.role, "value") else str(user.role)
    learner_code = getattr(profile, "learner_id", None) or f"LRN-{user.id:06d}"

    # 1. Real Enrollments from DB (Active or Completed only)
    enrollments = (
        db.query(Enrollment)
        .filter(
            Enrollment.user_id == user.id,
            Enrollment.status.in_(["ACTIVE", "COMPLETED"]),
        )
        .order_by(Enrollment.enrolled_at.desc())
        .all()
    )
    enrolled_map: Dict[int, Enrollment] = {e.course_id: e for e in enrollments}

    # 2. Real Certificates from DB (chỉ hiển thị chứng chỉ thuộc các khóa học mà học viên đã thực sự đăng ký)
    certs = (
        db.query(Certificate)
        .filter(Certificate.user_id == user.id)
        .order_by(Certificate.issued_at.desc())
        .all()
    )
    cert_by_course_id: Dict[int, Certificate] = {}
    certificates_data = []
    for cert in certs:
        # Bỏ qua chứng chỉ mồ côi nếu học viên chưa từng đăng ký khóa học này
        if cert.course_id not in enrolled_map:
            logger.warning(
                f"[Auth] Bo qua chung chi mo coi #{cert.id} (khoa #{cert.course_id}) vi hoc vien #{user.id} chua dang ky."
            )
            continue

        cert_by_course_id[cert.course_id] = cert
        course_title = cert.course.title if cert.course else f"Course #{cert.course_id}"
        certificates_data.append(
            {
                "id": cert.id,
                "code": cert.certificate_code,
                "title": f"Chứng Chỉ Hoàn Thành: {course_title}",
                "course_id": cert.course_id,
                "course_title": course_title,
                "category": "COURSE_COMPLETION",
                "category_label": "Chứng chỉ hoàn thành",
                "issuer": "NexaLearn AI Platform",
                "issued_at": cert.issued_at.strftime("%d/%m/%Y") if cert.issued_at else None,
                "hash_sha256": _compute_file_sha256(
                    cert.pdf_file_path, f"{cert.certificate_code}:{cert.user_id}:{cert.course_id}"
                ),
                "grade": "Hoàn Thành",
                "download_url": f"/api/v1/quizzes/certificate/{cert.id}/download",
                "qr_code_data": f"/api/v1/quizzes/certificates/verify/{cert.certificate_code}",
                "badge_color": "purple",
            }
        )

    course_ids = list(enrolled_map.keys())
    watched_by_course = (
        {
            cid: secs
            for cid, secs in CourseService.watch_seconds_by_course(db, user.id).items()
            if cid in enrolled_map
        }
        if course_ids
        else {}
    )
    enrolled_courses_data = []
    if course_ids:
        courses = db.query(Course).filter(Course.id.in_(course_ids)).all()
        course_by_id = {c.id: c for c in courses}

        all_lessons = (
            db.query(Lesson, CourseModule.course_id)
            .join(CourseModule, Lesson.module_id == CourseModule.id)
            .filter(CourseModule.course_id.in_(course_ids))
            .order_by(CourseModule.week_number.asc(), Lesson.lesson_order.asc())
            .all()
        )
        lessons_by_course: Dict[int, List[Lesson]] = {}
        all_lesson_ids: List[int] = []
        for lesson, cid in all_lessons:
            lessons_by_course.setdefault(cid, []).append(lesson)
            all_lesson_ids.append(lesson.id)

        quiz_by_lesson: Dict[int, int] = {}
        if all_lesson_ids:
            quizzes = db.query(Quiz.id, Quiz.lesson_id).filter(Quiz.lesson_id.in_(all_lesson_ids)).all()
            for q_id, l_id in quizzes:
                quiz_by_lesson.setdefault(l_id, q_id)

        for cid in course_ids:
            course = course_by_id.get(cid)
            if not course:
                continue
            enrollment = enrolled_map.get(cid)
            c_lessons = lessons_by_course.get(cid, [])
            progress = CourseService.calculate_course_progress(db, user.id, cid)
            total_lessons = progress["total_lessons"]
            completed_lessons = progress["completed_lessons"]
            progress_pct = progress["progress_percent"]
            completed_ids = set(progress["completed_lesson_ids"])
            seconds_learned = watched_by_course.get(cid, 0)
            total_seconds = sum(int(l.duration_seconds or 0) for l in c_lessons)
            next_lesson = next((lesson for lesson in c_lessons if lesson.id not in completed_ids), None)
            learn_url = (f"/quiz/lesson/{next_lesson.id}" if next_lesson.lesson_type.value == "QUIZ"
                         else f"/learn/{next_lesson.id}") if next_lesson else f"/courses/{course.id}"
            first_quiz_id = next(
                (quiz_by_lesson[l.id] for l in c_lessons if l.id in quiz_by_lesson),
                None,
            )
            cert = cert_by_course_id.get(cid)
            is_done = progress["is_completed"]
            enrolled_courses_data.append(
                {
                    "id": course.id,
                    "course_id": course.id,
                    "title": course.title,
                    "slug": course.slug,
                    "thumbnail": course.thumbnail_url,
                    "thumbnail_url": course.thumbnail_url,
                    "category": course.category or "AI & Machine Learning",
                    "instructor": course.instructor.full_name if course.instructor else "",
                    "progress_percent": progress_pct,
                    "completed_lessons": completed_lessons,
                    "total_lessons": total_lessons,
                    "hours_learned": round(seconds_learned / 3600.0, 1),
                    "total_hours": round(total_seconds / 3600.0, 1),
                    "status": "Đã Hoàn Thành" if is_done else "Đang Học",
                    "certificate_code": cert.certificate_code if cert else None,
                    "learn_url": learn_url,
                    "next_lesson_id": next_lesson.id if next_lesson else None,
                    "quiz_url": f"/quiz/{first_quiz_id}" if first_quiz_id else f"/courses/{course.id}",
                    "enrolled_at": enrollment.enrolled_at.isoformat() if enrollment and enrollment.enrolled_at else None,
                }
            )

    total_seconds_watched = sum(watched_by_course.values())
    total_hours_learned = round(float(total_seconds_watched or 0) / 3600.0, 1)

    # 4. Wallet & AI Tokens (strict None checks so 0 is preserved!)
    wallet_balance = user.wallet_balance if user.wallet_balance is not None else 0
    ai_tokens = user.ai_tokens if user.ai_tokens is not None else 0
    totp_enabled = bool(getattr(user, "totp_enabled", False))
    user_timezone = getattr(user, "timezone", None) or "Asia/Ho_Chi_Minh"
    sound_enabled = (
        bool(getattr(user, "sound_enabled", True))
        if getattr(user, "sound_enabled", None) is not None
        else True
    )
    linked_accounts = (
        user.linked_accounts_json
        if getattr(user, "linked_accounts_json", None) is not None
        else {}
    )
    learning_goals = (
        profile.learning_goals_json
        if getattr(profile, "learning_goals_json", None) is not None
        else []
    )
    bookmarks = (
        profile.bookmarks_json
        if getattr(profile, "bookmarks_json", None) is not None
        else []
    )
    skill_score_val = float(profile.skill_score if profile.skill_score is not None else 0.0)
    learning_streak_val = int(profile.learning_streak if profile.learning_streak is not None else 0)

    paid_orders = (
        db.query(Order)
        .filter(Order.user_id == user.id, Order.status == OrderStatus.PAID)
        .all()
    )

    resolved_avatar_url = profile.avatar_url or None
    # Nếu là đường dẫn tĩnh cục bộ cũ (/static/avatars/...) nhưng file không còn trên ổ đĩa do container restart
    if resolved_avatar_url and resolved_avatar_url.startswith("/static/avatars/"):
        filename = resolved_avatar_url.split("/")[-1]
        local_path = os.path.join(_AVATAR_DIR, filename)
        if not os.path.isfile(local_path):
            resolved_avatar_url = None

    vip_active = is_user_vip_active(user)
    vip_plan_code = getattr(user, "vip_plan", None) if vip_active else None
    vip_expires_dt = getattr(user, "vip_expires_at", None)
    vip_plan_name = MEMBERSHIP_PLANS.get(vip_plan_code, {}).get("name") if vip_plan_code else None

    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": user_role_val,
        "daily_quota": user.daily_quota,
        "used_quota": user.used_quota,
        "wallet_balance": wallet_balance,
        "ai_tokens": ai_tokens,
        "is_vip": vip_active,
        "vip_plan": vip_plan_code,
        "vip_plan_name": vip_plan_name,
        "vip_expires_at": vip_expires_dt.isoformat() if vip_expires_dt else None,
        "is_active": user.is_active,
        "email_verified": user.email_verified_at is not None,
        "totp_enabled": totp_enabled,
        "timezone": user_timezone,
        "sound_enabled": sound_enabled,
        "linked_accounts_json": linked_accounts,
        "created_at": user.created_at.isoformat() if user.created_at else None,
        "avatar_url": resolved_avatar_url,
        "learner_id": learner_code,
        "headline": profile.headline or "",
        "learning_track": profile.learning_track or "",
        "organization": profile.organization or "",
        "experience_level": profile.experience_level or "",
        "skill_score": skill_score_val,
        "learning_streak": learning_streak_val,
        "learning_goals_json": learning_goals,
        "bookmarks_json": bookmarks,
        "student_profile": {
            "learner_id": learner_code,
            "avatar_url": resolved_avatar_url,
            "headline": profile.headline or "",
            "learning_track": profile.learning_track or "",
            "organization": profile.organization or "",
            "experience_level": profile.experience_level or "",
            "skill_score": skill_score_val,
            "learning_streak": learning_streak_val,
            "learning_goals_json": learning_goals,
            "bookmarks_json": bookmarks,
        },
        "total_hours_learned": total_hours_learned,
        "phone": profile.phone or "",
        "zalo_phone": profile.zalo_phone or "",
        "zalo_linked": bool(profile.zalo_linked) if profile.zalo_linked is not None else False,
        "backup_email": profile.backup_email or "",
        "address": profile.address or "",
        "github": profile.github or "",
        "linkedin": profile.linkedin or "",
        "portfolio": profile.portfolio or "",
        "skills": profile.skills if profile.skills is not None else [],
        "projects": profile.projects if profile.projects is not None else [],
        "radar_skills": profile.radar_skills if profile.radar_skills is not None else [],
        "learning_rhythm": profile.learning_rhythm if profile.learning_rhythm is not None else [],
        "notify_zalo": bool(profile.notify_zalo) if profile.notify_zalo is not None else False,
        "notify_email": bool(profile.notify_email) if profile.notify_email is not None else True,
        "notify_exam_schedule": bool(profile.notify_exam_schedule) if profile.notify_exam_schedule is not None else True,
        "certificates": certificates_data,
        "enrolled_courses": enrolled_courses_data,
        "paid_orders_count": len(paid_orders),
        "identity_verification_status": "UNVERIFIED",
        "identity_verification_supported": False,
    }


@router.get("/me")
def get_me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Lấy thông tin tài khoản và hồ sơ học viên từ MySQL."""
    return _build_full_profile(current_user, db)


@router.put("/me")
def update_me(
    req: UpdateProfileRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Cập nhật thông tin cá nhân, học vấn, Zalo, địa chỉ và cài đặt thông báo của học viên."""
    if req.full_name is not None and req.full_name.strip():
        current_user.full_name = req.full_name.strip()

    if req.email is not None and req.email.strip():
        candidate_email = req.email.strip().lower()
        try:
            _EMAIL_ADAPTER.validate_python(candidate_email)
        except ValidationError:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Định dạng email không hợp lệ.",
            )
        conflict = (
            db.query(User)
            .filter(func.lower(User.email) == candidate_email, User.id != current_user.id)
            .first()
        )
        if conflict:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Email '{candidate_email}' đã được sử dụng bởi tài khoản khác.",
            )
        if current_user.email != candidate_email:
            current_user.email_verified_at = None
            current_user.email_verification_sent_at = None
        current_user.email = candidate_email

    profile = db.query(StudentProfile).filter(StudentProfile.user_id == current_user.id).first()
    if not profile:
        profile = StudentProfile(user_id=current_user.id, learner_id=f"LRN-{current_user.id:06d}")
        db.add(profile)

    if req.avatar_url is not None:
        clean_avatar = req.avatar_url.strip()
        if not clean_avatar:
            profile.avatar_url = None
        elif clean_avatar.startswith("data:image/"):
            try:
                # Tự động tối ưu hóa chuỗi Base64 Data URL để lưu trực tiếp vào MySQL bền vững
                header, base64_str = clean_avatar.split(",", 1)
                img_data = base64.b64decode(base64_str)
                profile.avatar_url = _process_avatar_image(img_data)
            except Exception:
                profile.avatar_url = clean_avatar
        elif clean_avatar.startswith(("http://", "https://")):
            # Lưu trực tiếp URL ngoại vi (Unsplash, Google, GitHub, Facebook) vào DB
            # Tuyệt đối không ép chuyển thành file tĩnh cục bộ vì container trên Cloud là stateless
            profile.avatar_url = clean_avatar
        else:
            profile.avatar_url = clean_avatar
    if req.headline is not None:
        profile.headline = req.headline
    if req.learning_track is not None:
        profile.learning_track = req.learning_track
    if req.organization is not None:
        profile.organization = req.organization
    if req.experience_level is not None:
        profile.experience_level = req.experience_level
    if req.phone is not None:
        profile.phone = req.phone
    if req.zalo_phone is not None:
        profile.zalo_phone = req.zalo_phone
    if req.zalo_linked is not None:
        profile.zalo_linked = req.zalo_linked
    if req.backup_email is not None:
        profile.backup_email = req.backup_email
    if req.address is not None:
        profile.address = req.address
    if req.github is not None:
        profile.github = req.github
    if req.linkedin is not None:
        profile.linkedin = req.linkedin
    if req.portfolio is not None:
        profile.portfolio = req.portfolio
    if req.skills is not None:
        profile.skills = req.skills
    if req.projects is not None:
        profile.projects = req.projects
    if req.radar_skills is not None:
        profile.radar_skills = req.radar_skills
    if req.learning_rhythm is not None:
        profile.learning_rhythm = req.learning_rhythm
    if req.notify_zalo is not None:
        profile.notify_zalo = req.notify_zalo
    if req.notify_email is not None:
        profile.notify_email = req.notify_email
    if req.notify_exam_schedule is not None:
        profile.notify_exam_schedule = req.notify_exam_schedule

    db.commit()
    db.refresh(current_user)
    db.refresh(profile)

    full_profile = _build_full_profile(current_user, db)
    event_hub.publish_user_sync(
        current_user.id,
        "PROFILE_UPDATED",
        {
            "user_id": current_user.id,
            "avatar_url": profile.avatar_url,
            "full_name": current_user.full_name,
            "email": current_user.email,
            "headline": profile.headline or "",
            "learning_track": profile.learning_track or "",
            "organization": profile.organization or "",
            "experience_level": profile.experience_level or "",
            "skill_score": float(profile.skill_score or 0.0),
            "learning_streak": int(profile.learning_streak or 0),
        },
    )

    return full_profile


@router.post("/avatar")
async def upload_avatar(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Tải lên file ảnh đại diện cá nhân mới (kiểm tra magic bytes & dung lượng <= 5MB)."""
    contents = await file.read(MAX_AVATAR_BYTES + 1)
    if not contents:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File ảnh đại diện không được để trống.",
        )
    if len(contents) > MAX_AVATAR_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Kích thước ảnh đại diện tối đa 5MB.",
        )

    verified_ext = _detect_image_extension(contents)
    if not verified_ext:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Nội dung file không phải ảnh hợp lệ (chỉ hỗ trợ PNG, JPG, WEBP, GIF).",
        )

    # 1. Tối ưu hóa ảnh với Pillow thành WebP Base64 Data URL (~10-25KB) lưu thẳng vào MySQL bền vững
    avatar_url = _process_avatar_image(contents)

    # 2. Ghi file cục bộ nếu có ổ đĩa để fallback cho cache tĩnh
    try:
        os.makedirs(_AVATAR_DIR, exist_ok=True)
        unique_filename = f"avatar_u{current_user.id}_{uuid.uuid4().hex[:8]}{verified_ext}"
        dest_path = os.path.join(_AVATAR_DIR, unique_filename)

        def _write_file():
            with open(dest_path, "wb") as buffer:
                buffer.write(contents)

        await anyio.to_thread.run_sync(_write_file)
    except Exception as io_err:
        logger.debug(f"[Avatar Upload] Ghi cache đĩa cục bộ thất bại (không ảnh hưởng): {io_err}")

    try:
        profile = db.query(StudentProfile).filter(StudentProfile.user_id == current_user.id).first()
        if not profile:
            profile = StudentProfile(user_id=current_user.id, learner_id=f"LRN-{current_user.id:06d}")
            db.add(profile)

        profile.avatar_url = avatar_url
        db.commit()
        db.refresh(profile)
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Lỗi khi lưu ảnh đại diện vào cơ sở dữ liệu: {str(exc)}",
        )

    event_hub.publish_user_sync(
        current_user.id,
        "PROFILE_UPDATED",
        {
            "user_id": current_user.id,
            "avatar_url": avatar_url,
            "full_name": current_user.full_name,
            "email": current_user.email,
        },
    )

    event_hub.publish_user_sync(
        current_user.id,
        "PROFILE_UPDATED",
        {"user_id": current_user.id, "avatar_url": avatar_url},
    )

    return {
        "success": True,
        "avatar_url": avatar_url,
        "message": "Cập nhật ảnh đại diện cá nhân thành công!",
    }


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(..., min_length=12, max_length=128)


@router.post("/change-password")
def change_password(
    req: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Đổi mật khẩu tài khoản học viên an toàn với salted PBKDF2-HMAC-SHA256."""
    if not verify_password(req.current_password, current_user.hashed_password):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mật khẩu hiện tại không chính xác.",
        )
    current_user.hashed_password = get_password_hash(req.new_password)
    db.commit()
    return {"success": True, "message": "Đổi mật khẩu tài khoản thành công!"}


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


@router.post("/forgot-password")
def forgot_password(req: ForgotPasswordRequest, db: Session = Depends(get_db)):
    """Gửi mã xác nhận OTP 6 chữ số qua email để khôi phục mật khẩu."""
    clean_email = req.email.strip().lower()
    user = db.query(User).filter(func.lower(User.email) == clean_email).first()
    if not user:
        return {
            "ok": True,
            "message": "Nếu email tồn tại trong hệ thống, mã xác nhận (OTP) đã được gửi đến hộp thư của bạn.",
        }

    otp_code = f"{random.randint(100000, 999999)}"
    reset_token = uuid.uuid4().hex
    expires_at = datetime.utcnow() + timedelta(minutes=15)

    try:
        db.execute(
            text("UPDATE password_resets SET is_used = TRUE WHERE LOWER(email) = :em AND is_used = FALSE"),
            {"em": clean_email},
        )
        db.execute(
            text("""
                INSERT INTO password_resets (email, otp_code, reset_token, expires_at, is_used, created_at)
                VALUES (:em, :otp, :tok, :exp, FALSE, :now)
            """),
            {
                "em": clean_email,
                "otp": otp_code,
                "tok": reset_token,
                "exp": expires_at,
                "now": datetime.utcnow(),
            },
        )
        db.commit()
    except Exception as e:
        logger.error(f"[-] Loi luu password_reset: {e}")
        db.rollback()

    user_display_name = user.full_name or clean_email
    email_html = f"""
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 500px; margin: 0 auto; padding: 24px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px;">
        <div style="text-align: center; margin-bottom: 20px;">
            <h1 style="color: #FF6A00; margin: 0; font-size: 22px; font-weight: 800;">NexaLearn AI Platform</h1>
            <p style="color: #64748b; font-size: 13px; margin-top: 4px;">Khôi Phục Mật Khẩu Tài Khoản</p>
        </div>
        <p style="color: #334155; font-size: 14px; line-height: 1.6;">
            Xin chào <strong>{user_display_name}</strong>,
        </p>
        <p style="color: #334155; font-size: 14px; line-height: 1.6;">
            Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản NexaLearn của bạn. Vui lòng sử dụng mã xác nhận OTP dưới đây để hoàn tất việc đổi mật khẩu mới:
        </p>
        <div style="text-align: center; margin: 24px 0;">
            <span style="display: inline-block; font-family: monospace; font-size: 32px; font-weight: 800; letter-spacing: 6px; color: #FF6A00; background: #FFF7ED; padding: 12px 24px; border-radius: 12px; border: 1px dashed #FDBA74;">
                {otp_code}
            </span>
        </div>
        <p style="color: #64748b; font-size: 12px; line-height: 1.6;">
            • Mã OTP này có hiệu lực trong vòng <strong>15 phút</strong>.<br/>
            • Tuyệt đối không chia sẻ mã này cho bất kỳ ai để bảo vệ an toàn tài khoản.<br/>
            • Nếu bạn không yêu cầu hành động này, vui lòng bỏ qua email.
        </p>
        <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
        <p style="text-align: center; color: #94a3b8; font-size: 11px; margin: 0;">
            © 2026 NexaLearn Security System • Bảo mật danh tính học viên
        </p>
    </div>
    """
    EmailService.send_system_email(
        recipient=clean_email,
        subject="[NexaLearn] Mã OTP Xác Nhận Đặt Lại Mật Khẩu",
        html_content=email_html,
        text_content=f"Mã OTP đặt lại mật khẩu NexaLearn của bạn là: {otp_code}. Mã có hiệu lực trong 15 phút.",
    )

    return {
        "ok": True,
        "message": f"Mã xác nhận (OTP) 6 chữ số đã được gửi tới hộp thư {clean_email}. Vui lòng kiểm tra email của bạn.",
    }


class ResetPasswordRequest(BaseModel):
    email: EmailStr
    otp_code: str = Field(..., min_length=4, max_length=10)
    new_password: str = Field(..., min_length=12, max_length=128)


@router.post("/reset-password")
def reset_password(req: ResetPasswordRequest, db: Session = Depends(get_db)):
    """Xác nhận mã OTP và đặt lại mật khẩu mới cho tài khoản."""
    clean_email = req.email.strip().lower()
    clean_otp = req.otp_code.strip()
    if len(req.new_password) < 6:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mật khẩu mới cần tối thiểu 6 ký tự.",
        )

    user = db.query(User).filter(func.lower(User.email) == clean_email).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Tài khoản email không tồn tại trong hệ thống.",
        )

    row = db.execute(
        text("""
            SELECT id, expires_at, is_used FROM password_resets
            WHERE LOWER(email) = :em AND otp_code = :otp AND is_used = FALSE
            ORDER BY id DESC LIMIT 1
        """),
        {"em": clean_email, "otp": clean_otp},
    ).first()

    if not row:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mã OTP không chính xác hoặc đã được sử dụng.",
        )

    rec_id, expires_at, is_used = row[0], row[1], row[2]
    if datetime.utcnow() > expires_at:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mã OTP đã hết hạn (quá 15 phút). Vui lòng yêu cầu mã mới.",
        )

    user.hashed_password = get_password_hash(req.new_password)
    db.execute(text("UPDATE password_resets SET is_used = TRUE WHERE id = :id"), {"id": rec_id})
    db.commit()

    record_and_push_notification(
        db=db,
        user_id=user.id,
        title="Mật khẩu tài khoản đã được thay đổi",
        message="Mật khẩu của bạn vừa được đặt lại thành công qua xác thực email OTP.",
        notif_type="SYSTEM",
        link="/profile",
        event_type="PASSWORD_RESET_SUCCESS",
    )

    return {
        "ok": True,
        "message": "Đặt lại mật khẩu thành công! Bạn có thể đăng nhập bằng mật khẩu mới ngay.",
    }


class PreferencesUpdateRequest(BaseModel):
    timezone: Optional[str] = None
    sound_enabled: Optional[bool] = None
    linked_accounts_json: Optional[Any] = None
    learning_goals_json: Optional[Any] = None
    bookmarks_json: Optional[Any] = None


@router.put("/preferences")
def update_preferences(
    req: PreferencesUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lưu cấu hình cá nhân (`timezone`, `sound_enabled`, `linked_accounts_json`, `learning_goals_json`, `bookmarks_json`) và phát `PROFILE_UPDATED`."""
    profile = db.query(StudentProfile).filter(StudentProfile.user_id == current_user.id).first()
    if not profile:
        profile = StudentProfile(user_id=current_user.id, learner_id=f"LRN-{current_user.id:06d}")
        db.add(profile)

    if req.timezone is not None and req.timezone.strip():
        current_user.timezone = req.timezone.strip()[:64]
    if req.sound_enabled is not None:
        current_user.sound_enabled = bool(req.sound_enabled)
    if req.linked_accounts_json is not None:
        current_user.linked_accounts_json = req.linked_accounts_json
    if req.learning_goals_json is not None:
        profile.learning_goals_json = req.learning_goals_json
    if req.bookmarks_json is not None:
        profile.bookmarks_json = req.bookmarks_json

    db.commit()
    db.refresh(current_user)
    db.refresh(profile)

    event_hub.publish_user_sync(
        current_user.id,
        "PROFILE_UPDATED",
        {
            "user_id": current_user.id,
            "timezone": current_user.timezone,
            "sound_enabled": bool(current_user.sound_enabled),
            "linked_accounts_json": current_user.linked_accounts_json,
            "learning_goals_json": profile.learning_goals_json,
            "bookmarks_json": profile.bookmarks_json,
        },
    )

    full_profile = _build_full_profile(current_user, db)
    return {
        "success": True,
        **full_profile,
    }


@router.get("/activity-streak")
def get_activity_streak(
    limit: int = Query(50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Lấy lịch sử LearningActivityEvent gần đây cùng chuỗi ngày học liên tiếp thực tế."""
    events = (
        db.query(LearningActivityEvent)
        .filter(LearningActivityEvent.user_id == current_user.id)
        .order_by(desc(LearningActivityEvent.created_at), desc(LearningActivityEvent.id))
        .limit(limit)
        .all()
    )
    streak_info = CourseService.compute_user_streak(db, current_user.id)
    local_zone = ZoneInfo("Asia/Ho_Chi_Minh")
    local_now = datetime.now(local_zone)
    monday = (local_now - timedelta(days=local_now.weekday())).replace(hour=0, minute=0, second=0, microsecond=0)
    week_start = monday.astimezone(timezone.utc).replace(tzinfo=None)
    enrolled_course_ids = {
        row[0]
        for row in db.query(Enrollment.course_id).filter(
            Enrollment.user_id == current_user.id,
            Enrollment.status.in_(["ACTIVE", "COMPLETED"]),
        )
    }
    lessons = db.query(Lesson.id, Lesson.lesson_type).join(CourseModule).filter(
        CourseModule.course_id.in_(enrolled_course_ids),
    ).all() if enrolled_course_ids else []
    completed = CourseService.completion_dates(db, current_user.id, lessons)
    study_seconds = sum(
        secs for cid, secs in CourseService.watch_seconds_by_course(db, current_user.id, week_start).items()
        if cid in enrolled_course_ids
    )
    return {
        "success": True,
        "user_id": current_user.id,
        "current_streak": streak_info["current_streak"],
        "total_active_days": streak_info["total_active_days"],
        "active_dates": streak_info["active_dates"],
        "week_study_seconds": study_seconds,
        "week_lessons_completed": sum(when >= week_start for when in completed.values()),
        "events": [
            {
                "id": ev.id,
                "event_type": ev.event_type,
                "course_id": ev.course_id,
                "lesson_id": ev.lesson_id,
                "score": float(ev.score) if ev.score is not None else None,
                "metadata_json": ev.metadata_json,
                "created_at": ev.created_at.isoformat() if ev.created_at else None,
            }
            for ev in events
        ],
    }


class TwoFAEnableRequest(BaseModel):
    code: str = Field(..., min_length=4, max_length=12)
    secret: Optional[str] = None


class TwoFADisableRequest(BaseModel):
    password: Optional[str] = None
    code: Optional[str] = None


@router.post("/2fa/setup")
def setup_2fa(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Khởi tạo mã bí mật TOTP 2FA mới và trả về `secret` + `otpauth_url`."""
    if getattr(current_user, "totp_enabled", False):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="2FA đã được kích hoạt. Vui lòng tắt 2FA trước khi thiết lập lại.",
        )

    secret = pyotp.random_base32()
    current_user.totp_secret = secret
    db.commit()
    db.refresh(current_user)

    otpauth_url = pyotp.TOTP(secret).provisioning_uri(
        name=current_user.email,
        issuer_name="NexaLearn AI",
    )
    return {
        "success": True,
        "secret": secret,
        "otpauth_url": otpauth_url,
        "totp_enabled": bool(current_user.totp_enabled),
    }


@router.post("/2fa/enable")
def enable_2fa(
    req: TwoFAEnableRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Xác thực mã TOTP bằng `pyotp` (`valid_window=1`) và kích hoạt 2FA cho tài khoản."""
    secret = current_user.totp_secret or req.secret
    if not secret:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Chưa khởi tạo mã bí mật 2FA. Hãy gọi /api/v1/auth/2fa/setup trước.",
        )

    clean_code = req.code.strip().replace(" ", "")
    if not pyotp.TOTP(secret).verify(clean_code, valid_window=1):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mã xác thực 2FA không hợp lệ hoặc đã hết hạn.",
        )

    current_user.totp_secret = secret
    current_user.totp_enabled = True
    db.add(
        AuditLog(
            user_id=current_user.id,
            action="AUTH_2FA_ENABLED",
            details={"email": current_user.email},
        )
    )
    db.commit()
    db.refresh(current_user)

    record_and_push_notification(
        db,
        user_id=current_user.id,
        title="Đã kích hoạt xác thực 2FA",
        message="Bảo mật hai yếu tố (TOTP) đã được bật cho tài khoản của bạn.",
        notif_type="SECURITY",
        link="/settings",
        commit=True,
    )
    event_hub.publish_user_sync(
        current_user.id,
        "PROFILE_UPDATED",
        {"user_id": current_user.id, "totp_enabled": True},
    )
    return {
        "success": True,
        "totp_enabled": True,
        "message": "Đã bật xác thực 2 yếu tố (2FA) thành công!",
    }


@router.post("/2fa/disable")
def disable_2fa(
    req: TwoFADisableRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Xác minh mật khẩu hoặc mã TOTP để tắt 2FA."""
    if not req.password and not req.code:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cần cung cấp mật khẩu hoặc mã 2FA để tắt xác thực hai yếu tố.",
        )

    if req.password is not None:
        if not verify_password(req.password, current_user.hashed_password):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Mật khẩu không chính xác.",
            )

    if req.code is not None:
        clean_code = req.code.strip().replace(" ", "")
        if not current_user.totp_secret or not pyotp.TOTP(current_user.totp_secret).verify(
            clean_code, valid_window=1
        ):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Mã xác thực 2FA không chính xác.",
            )

    current_user.totp_enabled = False
    current_user.totp_secret = None
    db.add(
        AuditLog(
            user_id=current_user.id,
            action="AUTH_2FA_DISABLED",
            details={"email": current_user.email},
        )
    )
    db.commit()
    db.refresh(current_user)

    record_and_push_notification(
        db,
        user_id=current_user.id,
        title="Đã tắt xác thực 2FA",
        message="Bảo mật hai yếu tố (TOTP) đã được gỡ khỏi tài khoản của bạn.",
        notif_type="SECURITY",
        link="/settings",
        commit=True,
    )
    event_hub.publish_user_sync(
        current_user.id,
        "PROFILE_UPDATED",
        {"user_id": current_user.id, "totp_enabled": False},
    )
    return {
        "success": True,
        "totp_enabled": False,
        "message": "Đã tắt xác thực 2 yếu tố (2FA).",
    }


class EmailVerificationRequest(BaseModel):
    token: str = Field(min_length=1, max_length=4096)


@router.post("/email/verification/request")
def request_email_verification(
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    user = db.query(User).filter(User.id == current_user.id).populate_existing().with_for_update().one()
    if user.email_verified_at is not None:
        return {"email_verified": True, "message": "Email đã được xác thực."}
    now = datetime.utcnow()
    if user.email_verification_sent_at and now - user.email_verification_sent_at < timedelta(minutes=1):
        raise HTTPException(status_code=429, detail="Vui lòng chờ một phút trước khi gửi lại.")
    user.email_verification_sent_at = now
    target_email = user.email
    token = jwt.encode({
        "type": "verify_email", "sub": str(user.id), "email": target_email,
        "sv": user.auth_session_version, "exp": datetime.now(timezone.utc) + timedelta(minutes=30),
    }, settings.SECRET_KEY, algorithm=ALGORITHM)
    db.commit()

    url = f"{settings.FRONTEND_URL.rstrip('/')}/verify-email#{token}"
    result = EmailService.send_system_email(
        target_email, "Xác thực email NexaLearn",
        f'<p><a href="{escape(url, quote=True)}">Xác thực địa chỉ email</a>. Liên kết có hiệu lực 30 phút.</p>',
        f"Xác thực email NexaLearn trong 30 phút: {url}",
    )
    if not result.get("delivered"):
        raise HTTPException(status_code=503, detail="Chưa gửi được email xác thực. Vui lòng thử lại sau.")
    return {"email_verified": False, "message": "Đã gửi liên kết xác thực qua email."}


@router.post("/email/verification/confirm")
def confirm_email_verification(req: EmailVerificationRequest, db: Session = Depends(get_db)):
    invalid = HTTPException(status_code=400, detail="Liên kết xác thực không hợp lệ hoặc đã hết hạn.")
    try:
        claims = jwt.decode(req.token, settings.SECRET_KEY, algorithms=[ALGORITHM],
                            options={"require_exp": True, "require_sub": True})
        user_id = int(claims["sub"])
    except (JWTError, ValueError, TypeError):
        raise invalid
    if claims.get("type") != "verify_email":
        raise invalid
    user = db.query(User).filter(User.id == user_id, User.is_active.is_(True)).with_for_update().first()
    if not user or claims.get("email") != user.email or claims.get("sv") != user.auth_session_version:
        raise invalid
    if user.email_verified_at is None:
        user.email_verified_at = datetime.utcnow()
        db.commit()
    return {"email_verified": True}


@router.post("/logout-all")
def logout_all_sessions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Thu hồi access token và refresh token trên mọi thiết bị."""
    db.query(User).filter(User.id == current_user.id).update({
        User.auth_session_version: User.auth_session_version + 1,
    })
    db.add(
        AuditLog(
            user_id=current_user.id,
            action="AUTH_LOGOUT_ALL_SESSIONS",
            details={
                "email": current_user.email,
                "triggered_at": datetime.utcnow().isoformat(),
            },
        )
    )
    db.commit()

    record_and_push_notification(
        db,
        user_id=current_user.id,
        title="Đăng xuất khỏi tất cả thiết bị",
        message="Yêu cầu thu hồi toàn bộ phiên đăng nhập trên các thiết bị khác đã được thực hiện.",
        notif_type="SECURITY",
        link="/settings",
        event_type="SESSION_REVOKED",
        payload={"user_id": current_user.id},
        commit=True,
    )
    return {
        "success": True,
        "message": "Đã đăng xuất khỏi tất cả thiết bị và ghi nhật ký bảo mật.",
    }


# ============================================================
# OAUTH 2.0 SOCIAL LOGIN & ACCOUNT LINKING (GOOGLE / FACEBOOK / APPLE)
# ============================================================
SUPPORTED_OAUTH_PROVIDERS = ("google", "facebook", "apple")
_OAUTH_EXCHANGE_STORE: Dict[str, Dict[str, Any]] = {}


def _get_oauth_provider_config(provider: str) -> Dict[str, Any]:
    prov = (provider or "").strip().lower()
    if prov not in SUPPORTED_OAUTH_PROVIDERS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Nhà cung cấp '{provider}' không được hỗ trợ. Hỗ trợ: google, facebook, apple.",
        )
    backend_base = (getattr(settings, "BACKEND_URL", None) or "http://127.0.0.1:8000").rstrip("/")
    override_uri = (getattr(settings, f"{prov.upper()}_REDIRECT_URI", "") or "").strip()
    redirect_uri = override_uri or f"{backend_base}/api/v1/auth/oauth/{prov}/callback"

    if prov == "google":
        client_id = (getattr(settings, "GOOGLE_CLIENT_ID", "") or "").strip()
        client_secret = (getattr(settings, "GOOGLE_CLIENT_SECRET", "") or "").strip()
        return {
            "provider": "google",
            "label": "Google",
            "client_id": client_id,
            "client_secret": client_secret,
            "configured": bool(client_id and client_secret),
            "redirect_uri": redirect_uri,
            "auth_endpoint": "https://accounts.google.com/o/oauth2/v2/auth",
            "token_endpoint": "https://oauth2.googleapis.com/token",
            "userinfo_endpoint": "https://www.googleapis.com/oauth2/v3/userinfo",
            "scope": "openid email profile",
        }
    if prov == "facebook":
        client_id = (getattr(settings, "FACEBOOK_CLIENT_ID", "") or "").strip()
        client_secret = (getattr(settings, "FACEBOOK_CLIENT_SECRET", "") or "").strip()
        return {
            "provider": "facebook",
            "label": "Facebook",
            "client_id": client_id,
            "client_secret": client_secret,
            "configured": bool(client_id and client_secret),
            "redirect_uri": redirect_uri,
            "auth_endpoint": "https://www.facebook.com/v20.0/dialog/oauth",
            "token_endpoint": "https://graph.facebook.com/v20.0/oauth/access_token",
            "userinfo_endpoint": "https://graph.facebook.com/v20.0/me?fields=id,name,email,picture.type(large)",
            "scope": "email,public_profile",
        }
    client_id = (getattr(settings, "APPLE_CLIENT_ID", "") or "").strip()
    client_secret = (getattr(settings, "APPLE_CLIENT_SECRET", "") or "").strip()
    return {
        "provider": "apple",
        "label": "Apple ID",
        "client_id": client_id,
        "client_secret": client_secret,
        "configured": bool(client_id and client_secret),
        "redirect_uri": redirect_uri,
        "auth_endpoint": "https://appleid.apple.com/auth/authorize",
        "token_endpoint": "https://appleid.apple.com/auth/token",
        "userinfo_endpoint": "",
        "scope": "name email",
    }


def _sign_oauth_state(payload: Dict[str, Any]) -> str:
    raw = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    b64 = base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")
    sig = hmac.new(settings.SECRET_KEY.encode("utf-8"), b64.encode("ascii"), hashlib.sha256).hexdigest()
    return f"{b64}.{sig}"


def _verify_oauth_state(state_token: str) -> Dict[str, Any]:
    if not state_token or "." not in state_token:
        raise HTTPException(status_code=400, detail="Tham số state OAuth không hợp lệ.")
    b64, sig = state_token.rsplit(".", 1)
    expected = hmac.new(settings.SECRET_KEY.encode("utf-8"), b64.encode("ascii"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(sig, expected):
        raise HTTPException(status_code=400, detail="Chữ ký state OAuth không hợp lệ (chống CSRF).")
    pad = "=" * ((4 - len(b64) % 4) % 4)
    try:
        data = json.loads(base64.urlsafe_b64decode(b64 + pad).decode("utf-8"))
    except Exception:
        raise HTTPException(status_code=400, detail="Không thể giải mã state OAuth.")
    if int(time.time()) > int(data.get("exp", 0)):
        raise HTTPException(status_code=400, detail="Phiên xác thực OAuth đã hết hạn. Vui lòng thử lại.")
    return data


def _upsert_oauth_user(
    db: Session,
    provider: str,
    email: str,
    full_name: Optional[str] = None,
    avatar_url: Optional[str] = None,
    link_user_id: Optional[int] = None,
) -> User:
    clean_email = email.strip().lower()
    prov = provider.strip().lower()
    prov_label = {"google": "Google", "facebook": "Facebook", "apple": "Apple ID"}.get(prov, prov.title())

    user: Optional[User] = None
    is_new = False

    if link_user_id is not None:
        user = db.query(User).filter(User.id == link_user_id).first()
        if not user:
            raise HTTPException(status_code=404, detail="Không tìm thấy tài khoản học viên để liên kết.")
    else:
        user = db.query(User).filter(func.lower(User.email) == clean_email).first()
        if not user:
            is_new = True
            resolved_name = (full_name or clean_email.split("@")[0]).strip()[:150]
            random_pwd = secrets.token_urlsafe(24)
            user = User(
                email=clean_email,
                hashed_password=get_password_hash(random_pwd),
                full_name=resolved_name,
                role=UserRole.STUDENT,
                daily_quota=20,
                used_quota=0,
                wallet_balance=0,
                ai_tokens=500,
                linked_accounts_json={prov: True, f"{prov}_email": clean_email},
                is_active=True,
            )
            db.add(user)
            db.flush()

    # Luôn cập nhật trạng thái liên kết nhà cung cấp vào linked_accounts_json
    linked = dict(user.linked_accounts_json or {}) if isinstance(user.linked_accounts_json, dict) else {}
    linked[prov] = True
    linked[f"{prov}_email"] = clean_email
    linked[f"{prov}_linked_at"] = datetime.utcnow().isoformat()
    user.linked_accounts_json = linked

    # Đảm bảo StudentProfile tồn tại duy nhất (tránh insert 2 lần khi SessionLocal autoflush=False)
    profile = db.query(StudentProfile).filter(StudentProfile.user_id == user.id).first()
    if not profile:
        profile = StudentProfile(
            user_id=user.id,
            learner_id=f"LRN-{user.id:06d}",
            avatar_url=avatar_url,
        )
        db.add(profile)
    elif avatar_url and not profile.avatar_url:
        profile.avatar_url = avatar_url

    db.add(
        AuditLog(
            user_id=user.id,
            action=f"AUTH_OAUTH_{prov.upper()}_{'REGISTER' if is_new else ('LINK' if link_user_id else 'LOGIN')}",
            details={"provider": prov, "oauth_email": clean_email},
        )
    )
    db.commit()
    db.refresh(user)

    record_and_push_notification(
        db=db,
        user_id=user.id,
        title=f"Đã liên kết tài khoản {prov_label}",
        message=(
            f"Chào mừng bạn gia nhập NexaLearn bằng {prov_label} ({clean_email})!"
            if is_new
            else f"Tài khoản của bạn đã được kết nối an toàn với {prov_label} ({clean_email})."
        ),
        notif_type="SECURITY",
        link="/settings",
        event_type="PROFILE_UPDATED",
        payload={"user_id": user.id, "linked_accounts_json": linked},
        commit=True,
    )
    return user


def _build_oauth_login_response(user: User, db: Session, provider: str) -> Dict[str, Any]:
    access_token = create_access_token(data={"sub": str(user.id), "role": user.role.value, "sv": user.auth_session_version})
    refresh_token = create_refresh_token(data={"sub": str(user.id), "role": user.role.value, "sv": user.auth_session_version})
    full_profile = _build_full_profile(user, db)
    return {
        "ok": True,
        "provider": provider,
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "user_id": user.id,
        "role": user.role.value,
        "user": full_profile,
    }


@router.get("/oauth/providers")
def list_oauth_providers():
    """Trả về trạng thái cấu hình cổng OAuth 2.0 (Google, Facebook, Apple)."""
    is_dev = (settings.ENVIRONMENT or "development").strip().lower() == "development"
    providers_info = {}
    for prov in SUPPORTED_OAUTH_PROVIDERS:
        cfg = _get_oauth_provider_config(prov)
        providers_info[prov] = {
            "provider": prov,
            "label": cfg["label"],
            "configured": cfg["configured"],
            "mode": "oauth2" if cfg["configured"] else ("dev_consent" if is_dev else "disabled"),
            "redirect_uri": cfg["redirect_uri"],
        }
    return {"providers": providers_info}


@router.get("/oauth/{provider}/start")
def oauth_start(
    provider: str,
    mode: str = Query("login", description="login hoặc link"),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """Khởi tạo luồng OAuth 2.0 (chuyển hướng chính thức nếu có Client ID/Secret, hoặc dev_consent ở local)."""
    cfg = _get_oauth_provider_config(provider)
    clean_mode = "link" if mode == "link" else "login"
    if clean_mode == "link" and current_user is None:
        raise HTTPException(status_code=401, detail="Vui lòng đăng nhập trước khi liên kết tài khoản.")

    if cfg["configured"]:
        state_payload: Dict[str, Any] = {
            "provider": cfg["provider"],
            "mode": clean_mode,
            "nonce": secrets.token_hex(8),
            "exp": int(time.time()) + 600,
        }
        if clean_mode == "link" and current_user is not None:
            state_payload["link_user_id"] = int(current_user.id)
        state = _sign_oauth_state(state_payload)

        params: Dict[str, str] = {
            "client_id": cfg["client_id"],
            "redirect_uri": cfg["redirect_uri"],
            "response_type": "code",
            "scope": cfg["scope"],
            "state": state,
        }
        if cfg["provider"] == "google":
            params["access_type"] = "offline"
            params["prompt"] = "select_account"
        elif cfg["provider"] == "apple":
            params["response_mode"] = "form_post"

        auth_url = f"{cfg['auth_endpoint']}?{urlencode(params)}"
        return {
            "mode": "oauth2",
            "provider": cfg["provider"],
            "label": cfg["label"],
            "auth_url": auth_url,
        }

    is_dev = (settings.ENVIRONMENT or "development").strip().lower() == "development"
    if not is_dev:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Cổng OAuth {cfg['label']} chưa được cấu hình Client ID / Secret trên máy chủ.",
        )

    return {
        "mode": "dev_consent",
        "provider": cfg["provider"],
        "label": cfg["label"],
        "auth_url": None,
        "redirect_uri": cfg["redirect_uri"],
        "message": f"Đang chạy chế độ liên kết cục bộ ({cfg['label']}). Điền {cfg['provider'].upper()}_CLIENT_ID trong .env để kích hoạt OAuth thật.",
    }


def _extract_oauth_profile(cfg: Dict[str, Any], code: str) -> Dict[str, Optional[str]]:
    prov = cfg["provider"]
    with httpx.Client(timeout=15.0) as client:
        if prov == "google":
            tok_resp = client.post(
                cfg["token_endpoint"],
                data={
                    "code": code,
                    "client_id": cfg["client_id"],
                    "client_secret": cfg["client_secret"],
                    "redirect_uri": cfg["redirect_uri"],
                    "grant_type": "authorization_code",
                },
            )
            tok_resp.raise_for_status()
            access_token = tok_resp.json().get("access_token")
            if not access_token:
                raise HTTPException(status_code=400, detail="Google không trả về access_token.")
            u_resp = client.get(
                cfg["userinfo_endpoint"],
                headers={"Authorization": f"Bearer {access_token}"},
            )
            u_resp.raise_for_status()
            u_data = u_resp.json()
            return {
                "email": u_data.get("email"),
                "full_name": u_data.get("name"),
                "avatar_url": u_data.get("picture"),
            }

        if prov == "facebook":
            tok_resp = client.get(
                cfg["token_endpoint"],
                params={
                    "client_id": cfg["client_id"],
                    "client_secret": cfg["client_secret"],
                    "redirect_uri": cfg["redirect_uri"],
                    "code": code,
                },
            )
            tok_resp.raise_for_status()
            access_token = tok_resp.json().get("access_token")
            if not access_token:
                raise HTTPException(status_code=400, detail="Facebook không trả về access_token.")
            u_resp = client.get(cfg["userinfo_endpoint"], params={"access_token": access_token})
            u_resp.raise_for_status()
            u_data = u_resp.json()
            pic = ((u_data.get("picture") or {}).get("data") or {}).get("url")
            fb_id = u_data.get("id")
            return {
                "email": u_data.get("email") or (f"fb_{fb_id}@facebook.nexalearn.local" if fb_id else None),
                "full_name": u_data.get("name"),
                "avatar_url": pic,
            }

        # Apple Sign In
        tok_resp = client.post(
            cfg["token_endpoint"],
            data={
                "code": code,
                "client_id": cfg["client_id"],
                "client_secret": cfg["client_secret"],
                "redirect_uri": cfg["redirect_uri"],
                "grant_type": "authorization_code",
            },
        )
        tok_resp.raise_for_status()
        id_token = tok_resp.json().get("id_token") or ""
        parts = id_token.split(".")
        if len(parts) < 2:
            raise HTTPException(status_code=400, detail="Apple không trả về id_token hợp lệ.")
        pad = "=" * ((4 - len(parts[1]) % 4) % 4)
        claims = json.loads(base64.urlsafe_b64decode(parts[1] + pad).decode("utf-8"))
        return {
            "email": claims.get("email"),
            "full_name": claims.get("email", "Apple Learner").split("@")[0],
            "avatar_url": None,
        }


@router.api_route("/oauth/{provider}/callback", methods=["GET", "POST"])
async def oauth_callback(
    provider: str,
    request: Request,
    db: Session = Depends(get_db),
):
    """Callback nhận authorization code từ Google / Facebook / Apple và cấp mã trao đổi 1 lần về Frontend."""
    cfg = _get_oauth_provider_config(provider)
    frontend_base = (getattr(settings, "FRONTEND_URL", None) or "http://localhost:5173").rstrip("/")

    if request.method == "POST":
        form = await request.form()
        code = str(form.get("code") or "").strip()
        state = str(form.get("state") or "").strip()
        err = str(form.get("error") or "").strip()
    else:
        code = (request.query_params.get("code") or "").strip()
        state = (request.query_params.get("state") or "").strip()
        err = (request.query_params.get("error") or "").strip()

    if err or not code:
        return RedirectResponse(
            url=f"{frontend_base}/oauth/callback?{urlencode({'error': err or 'cancelled', 'provider': cfg['provider']})}",
            status_code=302,
        )

    try:
        state_data = _verify_oauth_state(state)
        if state_data.get("provider") != cfg["provider"]:
            raise HTTPException(status_code=400, detail="Nhà cung cấp OAuth không khớp state.")

        profile_info = _extract_oauth_profile(cfg, code)
        email = (profile_info.get("email") or "").strip()
        if not email:
            raise HTTPException(status_code=400, detail=f"{cfg['label']} không cung cấp địa chỉ email.")

        link_uid = state_data.get("link_user_id")
        user = _upsert_oauth_user(
            db=db,
            provider=cfg["provider"],
            email=email,
            full_name=profile_info.get("full_name"),
            avatar_url=profile_info.get("avatar_url"),
            link_user_id=int(link_uid) if link_uid is not None else None,
        )

        # Cấp mã trao đổi ngắn hạn (hạn 90s) ký HMAC-SHA256 stateless để không lộ JWT trên URL
        # và không bị mất mã khi Uvicorn reload hoặc React StrictMode gọi đôi
        now_ts = int(time.time())
        exchange_code = _sign_oauth_state(
            {
                "typ": "oauth_exchange",
                "user_id": int(user.id),
                "provider": cfg["provider"],
                "mode": state_data.get("mode", "login"),
                "nonce": secrets.token_hex(8),
                "exp": now_ts + 90,
            }
        )

        return RedirectResponse(
            url=f"{frontend_base}/oauth/callback?{urlencode({'exchange_code': exchange_code, 'provider': cfg['provider'], 'mode': state_data.get('mode', 'login')})}",
            status_code=302,
        )
    except HTTPException as exc:
        return RedirectResponse(
            url=f"{frontend_base}/oauth/callback?{urlencode({'error': str(exc.detail), 'provider': cfg['provider']})}",
            status_code=302,
        )
    except httpx.HTTPStatusError as exc:
        err_body = exc.response.text[:300] if exc.response is not None else str(exc)
        logger.error(f"[-] OAuth HTTP error ({cfg['provider']}): {exc.response.status_code if exc.response else ''} {err_body}")
        detail_msg = "Xác thực OAuth thất bại."
        try:
            err_json = exc.response.json() if exc.response is not None else {}
            if isinstance(err_json, dict):
                detail_msg = (
                    err_json.get("error_description")
                    or (err_json.get("error", {}).get("message") if isinstance(err_json.get("error"), dict) else err_json.get("error"))
                    or detail_msg
                )
        except Exception:
            pass
        return RedirectResponse(
            url=f"{frontend_base}/oauth/callback?{urlencode({'error': str(detail_msg), 'provider': cfg['provider']})}",
            status_code=302,
        )
    except Exception as exc:
        logger.error(f"[-] OAuth callback error ({cfg['provider']}): {exc}")
        is_dev = (settings.ENVIRONMENT or "development").strip().lower() == "development"
        err_msg = f"Xác thực OAuth thất bại ({exc})" if is_dev else "Xác thực OAuth thất bại."
        return RedirectResponse(
            url=f"{frontend_base}/oauth/callback?{urlencode({'error': err_msg, 'provider': cfg['provider']})}",
            status_code=302,
        )


class OAuthExchangeRequest(BaseModel):
    exchange_code: str = Field(..., min_length=10)


@router.post("/oauth/exchange")
def oauth_exchange(req: OAuthExchangeRequest, db: Session = Depends(get_db)):
    """Đổi mã OAuth ký số ngắn hạn lấy cặp JWT Access Token + Refresh Token và hồ sơ đầy đủ."""
    raw_code = req.exchange_code.strip()
    try:
        entry = _verify_oauth_state(raw_code)
    except HTTPException:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mã trao đổi OAuth không hợp lệ hoặc đã hết hạn. Vui lòng thử đăng nhập lại.",
        )

    if entry.get("typ") != "oauth_exchange" or not entry.get("user_id"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mã trao đổi OAuth không hợp lệ. Vui lòng thử đăng nhập lại.",
        )

    user = db.query(User).filter(User.id == int(entry["user_id"])).first()
    if not user or not user.is_active:
        raise HTTPException(status_code=404, detail="Tài khoản không tồn tại hoặc đã bị khóa.")

    return _build_oauth_login_response(user, db, str(entry.get("provider") or "google"))


class OAuthDevConnectRequest(BaseModel):
    email: EmailStr
    full_name: Optional[str] = None
    mode: str = "login"  # "login" | "link"


@router.post("/oauth/{provider}/dev-connect")
def oauth_dev_connect(
    provider: str,
    req: OAuthDevConnectRequest,
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    """
    Liên kết & đăng nhập tài khoản Google / Facebook / Apple ở môi trường cục bộ (development)
    khi chưa cấu hình Client ID/Secret trên Google Cloud / Meta / Apple Developer.
    Lưu thật vào MySQL (`users`, `student_profiles`, `linked_accounts_json`, `audit_logs`) và cấp JWT thật.
    """
    is_dev = (settings.ENVIRONMENT or "development").strip().lower() == "development"
    if not is_dev:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Endpoint này chỉ khả dụng trong môi trường development.",
        )

    cfg = _get_oauth_provider_config(provider)
    link_uid = int(current_user.id) if (req.mode == "link" and current_user is not None) else None
    user = _upsert_oauth_user(
        db=db,
        provider=cfg["provider"],
        email=str(req.email),
        full_name=req.full_name,
        link_user_id=link_uid,
    )
    return _build_oauth_login_response(user, db, cfg["provider"])

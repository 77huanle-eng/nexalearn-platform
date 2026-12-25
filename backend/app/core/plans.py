"""
Gói Hội viên VIP (Subscription), Combo khóa học & Logic Học thử công khai (Free Preview).
Dùng chung giữa `payment.py`, `courses.py`, `videos.py`, `auth.py`.
"""
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.models.course import Course, CourseModule, Lesson, LessonType
from app.models.video import VideoAsset

PLAN_ID_PREFIX = "PLAN:"
PREVIEW_LIMIT_PER_COURSE = 2

MEMBERSHIP_PLANS: Dict[str, Dict[str, Any]] = {
    "VIP_MONTHLY": {
        "id": "VIP_MONTHLY",
        "code": "PLAN:VIP_MONTHLY",
        "kind": "SUBSCRIPTION",
        "name": "Hội viên VIP Tháng (All-in-One)",
        "tagline": "Mở khóa 100% toàn bộ khóa học Pro trong 30 ngày",
        "price": 199000,
        "original_price": 490000,
        "duration_days": 30,
        "bonus_tokens": 500,
        "badge": "Linh hoạt",
        "features": [
            "Truy cập không giới hạn toàn bộ khóa học trên hệ thống",
            "Không cần mua lẻ từng khóa trong 30 ngày",
            "Tặng +500 AI Tokens dùng AI Coach & Code Review",
            "Cấp chứng chỉ NexaLearn miễn phí khi hoàn thành",
        ],
    },
    "VIP_YEARLY": {
        "id": "VIP_YEARLY",
        "code": "PLAN:VIP_YEARLY",
        "kind": "SUBSCRIPTION",
        "name": "Hội viên VIP Năm (All-Access Pass)",
        "tagline": "Tiết kiệm 75% • Mở khóa toàn bộ khóa học cả năm",
        "price": 1490000,
        "original_price": 5880000,
        "duration_days": 365,
        "bonus_tokens": 2500,
        "badge": "Phổ biến nhất",
        "features": [
            "Mở khóa 100% tất cả khóa học hiện có và khóa mới trong 365 ngày",
            "Chỉ ~124.000 ₫/tháng so với mua lẻ từng khóa",
            "Tặng +2.500 AI Tokens cho Luận văn, Socratic & Sandbox",
            "Ưu tiên AI Mentor & Chứng chỉ NexaLearn không giới hạn",
        ],
    },
    "COMBO_CERT_PRO": {
        "id": "COMBO_CERT_PRO",
        "code": "PLAN:COMBO_CERT_PRO",
        "kind": "COMBO",
        "name": "Combo chuyên sâu",
        "tagline": "Các khóa có trong combo",
        "price": 890000,
        "original_price": 0,
        "duration_days": 0,
        "bonus_tokens": 300,
        "badge": "Combo chuyên sâu",
        "keywords": ("qiskit", "fastapi", "langgraph", "pqc"),
        "max_courses": 4,
        "features": [
            "Ghi danh các khóa có trong combo",
            "Danh sách học phần được cập nhật theo danh mục",
            "Tặng +300 AI Tokens thực hành ngay lập tức",
        ],
    },
    "COMBO_AI_FULL": {
        "id": "COMBO_AI_FULL",
        "code": "PLAN:COMBO_AI_FULL",
        "kind": "COMBO",
        "name": "Combo Trọn Bộ Toàn Bộ Khóa Pro",
        "tagline": "Mua 1 lần sở hữu trọn đời toàn bộ các khóa trả phí",
        "price": 1290000,
        "original_price": 0,
        "duration_days": 0,
        "bonus_tokens": 1000,
        "badge": "Combo trọn bộ",
        "keywords": (),
        "max_courses": 20,
        "features": [
            "Ghi danh vĩnh viễn toàn bộ các khóa học trả phí đang mở bán",
            "Xem danh sách khóa đi kèm",
            "Tặng +1.000 AI Tokens để thực hành mọi công cụ AI",
        ],
    },
}


def parse_plan_token(raw_token: str) -> Optional[str]:
    """Chuẩn hóa mã gói (`PLAN:VIP_MONTHLY` hoặc `VIP_MONTHLY`) về plan_id hợp lệ."""
    cleaned = str(raw_token or "").strip().upper()
    if cleaned.startswith(PLAN_ID_PREFIX):
        cleaned = cleaned[len(PLAN_ID_PREFIX):].strip()
    return cleaned if cleaned in MEMBERSHIP_PLANS else None


def is_user_vip_active(user: Optional[Any]) -> bool:
    """Kiểm tra người dùng hiện có gói Hội viên VIP còn hiệu lực hay không."""
    if not user:
        return False
    expires = getattr(user, "vip_expires_at", None)
    if not expires:
        return False
    if expires.tzinfo is not None:
        return expires > datetime.now(timezone.utc)
    return expires > datetime.utcnow()


def resolve_combo_courses(plan_id: str, db: Session) -> List[Course]:
    """Lấy danh sách các khóa học trả phí thực tế thuộc gói Combo từ MySQL."""
    plan = MEMBERSHIP_PLANS.get(plan_id)
    if not plan or plan["kind"] != "COMBO":
        return []

    paid_courses = (
        db.query(Course)
        .filter(Course.is_published == True, Course.is_free == False, Course.price > 0)
        .order_by(Course.id.asc())
        .all()
    )

    keywords = tuple(str(k).lower() for k in plan.get("keywords", ()))
    max_courses = int(plan.get("max_courses") or 10)
    if keywords:
        matched = [
            c for c in paid_courses
            if any(kw in (c.title or "").lower() or kw in (c.slug or "").lower() for kw in keywords)
        ]
        if len(matched) < max_courses:
            seen_ids = {c.id for c in matched}
            for c in paid_courses:
                if c.id not in seen_ids:
                    matched.append(c)
                    seen_ids.add(c.id)
                if len(matched) >= max_courses:
                    break
        return matched[:max_courses]
    return paid_courses if plan_id == "COMBO_AI_FULL" else paid_courses[:max_courses]


def serialize_plan_for_client(plan_id: str, db: Session) -> Optional[Dict[str, Any]]:
    """Chuyển đổi cấu hình gói VIP / Combo kèm danh sách khóa học thật cho Frontend."""
    plan = MEMBERSHIP_PLANS.get(plan_id)
    if not plan:
        return None
    item = dict(plan)
    item.pop("keywords", None)
    item.pop("max_courses", None)
    if plan["kind"] == "COMBO":
        courses = resolve_combo_courses(plan_id, db)
        item["included_courses"] = [
            {"id": c.id, "title": c.title, "price": int(c.price or 0)} for c in courses
        ]
        item["course_count"] = len(courses)
        item["original_price"] = sum(int(c.price or 0) for c in courses)
        original = item["original_price"]
        item["discount_percent"] = round(max(0, original - int(item["price"])) * 100 / original) if original else 0
        item["name"] = f"Combo {len(courses)} khóa học"
        item["badge"] = f"Tiết kiệm {item['discount_percent']}%" if item["discount_percent"] else ""
        item["tagline"] = "Ghi danh các khóa trong danh sách bên dưới."
        item["features"] = [course.title for course in courses]
        if item.get("bonus_tokens") and courses:
            item["features"].append(f"Tặng {item['bonus_tokens']:,} AI Tokens")
    else:
        total_paid = (
            db.query(Course)
            .filter(Course.is_published == True, Course.is_free == False, Course.price > 0)
            .count()
        )
        total_all = db.query(Course).filter(Course.is_published == True).count()
        item["course_count"] = total_all
        item["paid_course_count"] = total_paid
        original = int(item.get("original_price") or 0)
        price_val = int(item.get("price") or 0)
        discount_pct = round(max(0, original - price_val) * 100 / original) if original > price_val else 0
        item["discount_percent"] = discount_pct
        if plan_id == "VIP_YEARLY":
            monthly_equiv = round(price_val / 12)
            item["tagline"] = (
                f"Tiết kiệm {discount_pct}% • Mở khóa toàn bộ khóa học cả năm"
                if discount_pct > 0
                else "Mở khóa toàn bộ khóa học cả năm"
            )
            item["features"] = [
                "Mở khóa 100% tất cả khóa học hiện có và khóa mới trong 365 ngày",
                f"Chỉ ~{monthly_equiv:,} ₫/tháng so với mua lẻ từng khóa",
                f"Tặng +{int(item.get('bonus_tokens') or 0):,} AI Tokens cho Luận văn, Socratic & Sandbox",
                "Ưu tiên AI Mentor & Chứng chỉ NexaLearn không giới hạn",
            ]
    return item


def get_course_preview_lessons(course_id: int, db: Session, limit: int = PREVIEW_LIMIT_PER_COURSE) -> List[Tuple[Lesson, Optional[VideoAsset]]]:
    """
    Trả về tối đa `limit` bài học đầu tiên có video của khóa học để học thử công khai.
    Nếu khóa học chưa có bài video nào, lấy tối đa `limit` bài học đầu tiên không phải quiz.
    """
    ordered_lessons = (
        db.query(Lesson)
        .join(CourseModule, Lesson.module_id == CourseModule.id)
        .filter(CourseModule.course_id == course_id)
        .order_by(CourseModule.week_number.asc(), Lesson.lesson_order.asc(), Lesson.id.asc())
        .all()
    )
    if not ordered_lessons:
        return []

    lesson_ids = [l.id for l in ordered_lessons]
    videos = db.query(VideoAsset).filter(VideoAsset.lesson_id.in_(lesson_ids)).all()
    video_by_lesson = {v.lesson_id: v for v in videos}

    video_first = [
        (l, video_by_lesson[l.id])
        for l in ordered_lessons
        if l.id in video_by_lesson and (video_by_lesson[l.id].file_path or "").strip()
    ]
    if video_first:
        return video_first[:limit]

    non_quiz = [
        (l, video_by_lesson.get(l.id))
        for l in ordered_lessons
        if (l.lesson_type.value if hasattr(l.lesson_type, "value") else str(l.lesson_type)).upper() != "QUIZ"
    ]
    return non_quiz[:limit]


def get_course_preview_lesson_ids(course_id: int, db: Session, limit: int = PREVIEW_LIMIT_PER_COURSE) -> set:
    return {int(l.id) for l, _ in get_course_preview_lessons(course_id, db, limit=limit)}


def resolve_video_url_meta(video: Optional[VideoAsset]) -> Dict[str, Any]:
    raw_file_path = (video.file_path or "").strip() if video else ""
    is_yt = bool(raw_file_path and ("youtube.com" in raw_file_path or "youtu.be" in raw_file_path))
    if not video or not raw_file_path:
        v_url = None
    elif is_yt or raw_file_path.startswith(("http://", "https://")):
        v_url = raw_file_path
    else:
        v_url = f"/api/v1/videos/{video.id}/stream"
    return {
        "video_id": video.id if video else None,
        "video_url": v_url,
        "is_youtube": is_yt,
        "youtube_url": raw_file_path if is_yt else None,
    }


def is_lesson_free_preview(lesson: Optional[Lesson], db: Session) -> Tuple[bool, Optional[Course]]:
    """Kiểm tra một bài học có nằm trong 1–2 video học thử miễn phí của khóa học hay không."""
    if not lesson or not lesson.module_id:
        return False, None
    mod = db.query(CourseModule).filter(CourseModule.id == lesson.module_id).first()
    if not mod or not mod.course_id:
        return False, None
    course = db.query(Course).filter(Course.id == mod.course_id).first()
    if not course:
        return False, None
    preview_ids = get_course_preview_lesson_ids(course.id, db)
    return int(lesson.id) in preview_ids, course

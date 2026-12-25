import uuid
from datetime import datetime, timezone
from typing import Dict, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.plans import (
    get_course_preview_lessons,
    is_user_vip_active,
    resolve_video_url_meta,
)
from app.core.realtime import event_hub, record_and_push_notification
from app.core.security import get_current_user, get_optional_current_user
from app.db.session import get_db
from app.models.assessment import Quiz
from app.models.audit_log import AuditLog
from app.models.course import Course, CourseModule, Enrollment, Lesson
from app.models.payment import Order, OrderStatus
from app.models.platform_sync import WalletTransaction
from app.models.user import User, UserRole
from app.models.video import VideoProgress
from app.repositories.course_repository import CourseRepository
from app.services.course_service import CourseService

router = APIRouter(prefix="/api/v1/courses", tags=["Courses & Syllabus"])


def _compute_course_metrics(course: Course, real_enrolled_count: int) -> Dict[str, object]:
    """Tính số liệu thực tế của khóa học từ CSDL MySQL."""
    total_seconds = 0
    for mod in course.modules:
        for lesson in mod.lessons:
            total_seconds += int(lesson.duration_seconds or 0)

    duration_hours = round(total_seconds / 3600, 1) if total_seconds > 0 else 0
    category = getattr(course, "category", None) or "Chưa phân loại"
    partner = (
        course.instructor.full_name
        if (course.instructor and course.instructor.full_name)
        else "Ban Quản Trị Hệ Thống"
    )

    return {
        "rating": 0.0,
        "total_reviews": 0,
        "reviews_count": 0,
        "enrollment_count": int(real_enrolled_count),
        "enrolled_count": int(real_enrolled_count),
        "duration_hours": duration_hours,
        "category": category,
        "partner": partner,
    }


@router.get("")
@router.get("/")
def list_courses(
    category: Optional[str] = None,
    search: Optional[str] = None,
    sort: Optional[str] = "popular",
    skip: int = 0,
    limit: int = 50,
    enrolled_only: bool = False,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """
    Lấy danh sách các khóa học đã xuất bản kèm số liệu ghi danh và tiến độ thực tế từ MySQL.
    """
    repo = CourseRepository(db)
    if enrolled_only and current_user is None:
        raise HTTPException(status_code=401, detail="Đăng nhập để xem khóa học đã ghi danh.")
    courses = repo.list_published_courses(
        skip=skip, limit=limit, search=search,
        enrolled_user_id=current_user.id if enrolled_only else None,
    )

    course_ids = [c.id for c in courses]
    enrollment_counts: Dict[int, int] = {}
    total_modules_map: Dict[int, int] = {}
    total_lessons_map: Dict[int, int] = {}
    user_enrolled_map: Dict[int, Enrollment] = {}

    if course_ids:
        count_rows = (
            db.query(Enrollment.course_id, func.count(Enrollment.id))
            .filter(
                Enrollment.course_id.in_(course_ids),
                Enrollment.status.in_(["ACTIVE", "COMPLETED"]),
            )
            .group_by(Enrollment.course_id)
            .all()
        )
        enrollment_counts = {int(cid): int(cnt) for cid, cnt in count_rows}

        module_count_rows = (
            db.query(CourseModule.course_id, func.count(CourseModule.id))
            .filter(CourseModule.course_id.in_(course_ids))
            .group_by(CourseModule.course_id)
            .all()
        )
        total_modules_map = {int(cid): int(cnt) for cid, cnt in module_count_rows}

        lesson_count_rows = (
            db.query(CourseModule.course_id, func.count(Lesson.id))
            .join(Lesson, Lesson.module_id == CourseModule.id)
            .filter(CourseModule.course_id.in_(course_ids))
            .group_by(CourseModule.course_id)
            .all()
        )
        total_lessons_map = {int(cid): int(cnt) for cid, cnt in lesson_count_rows}

        if current_user is not None:
            user_enrollments = (
                db.query(Enrollment)
                .filter(
                    Enrollment.user_id == current_user.id,
                    Enrollment.course_id.in_(course_ids),
                    Enrollment.status.in_(["ACTIVE", "COMPLETED"]),
                )
                .all()
            )
            user_enrolled_map = {int(e.course_id): e for e in user_enrollments}

    result = []
    vip_active = is_user_vip_active(current_user)
    for c in courses:
        real_count = enrollment_counts.get(int(c.id), 0)
        metrics = _compute_course_metrics(c, real_count)

        if category and category != "Tất Cả" and str(metrics["category"]).strip().lower() != category.strip().lower():
            continue

        enrolled_row = user_enrolled_map.get(int(c.id))
        is_enrolled = (
            enrolled_row is not None
            and getattr(enrolled_row, "status", "") in ("ACTIVE", "COMPLETED")
        )
        progress = {}
        resume = None
        if is_enrolled and current_user is not None:
            progress = CourseService.calculate_course_progress(db, current_user.id, c.id)
            completed = set(progress["completed_lesson_ids"])
            resume = next(
                (lesson for module in c.modules for lesson in module.lessons if lesson.id not in completed),
                None,
            )

        total_mod = total_modules_map.get(int(c.id), len(c.modules) if hasattr(c, "modules") and c.modules else 0)
        total_les = total_lessons_map.get(
            int(c.id),
            sum(len(m.lessons) for m in c.modules) if hasattr(c, "modules") and c.modules else 0,
        )

        first_lesson = next(
            (lesson for module in c.modules for lesson in module.lessons),
            None,
        )
        result.append({
            "id": c.id,
            "title": c.title,
            "slug": c.slug,
            "description": c.description,
            "level": c.level.value if hasattr(c.level, "value") else str(c.level),
            "thumbnail_url": c.thumbnail_url,
            "instructor_name": c.instructor.full_name if (c.instructor and c.instructor.full_name) else "Ban Quản Trị Hệ Thống",
            "instructor": {
                "name": c.instructor.full_name if (c.instructor and c.instructor.full_name) else "Ban Quản Trị Hệ Thống",
                "email": c.instructor.email if c.instructor else "",
            },
            "total_modules": int(total_mod),
            "total_lessons": int(total_les),
            "rating": metrics["rating"],
            "total_reviews": metrics["total_reviews"],
            "reviews_count": metrics["reviews_count"],
            "enrollment_count": metrics["enrollment_count"],
            "enrolled_count": metrics["enrolled_count"],
            "duration_hours": metrics["duration_hours"],
            "category": metrics["category"],
            "partner": metrics["partner"],
            "price": getattr(c, "price", 0) if getattr(c, "price", None) is not None else 0,
            "original_price": getattr(c, "original_price", 0) if getattr(c, "original_price", None) is not None else 0,
            "is_free": bool(getattr(c, "is_free", False)),
            "is_ai_course": bool(getattr(c, "is_ai_course", False)),
            "token_cost_per_query": getattr(c, "token_cost_per_query", 0) if getattr(c, "token_cost_per_query", None) is not None else 0,
            "is_enrolled": is_enrolled,
            "vip_unlocked": vip_active,
            "has_access": bool(is_enrolled or getattr(c, "is_free", False) or vip_active),
            "progress": float(progress.get("progress_percent", 0.0)),
            "completed_lessons": progress.get("completed_lessons", 0),
            "first_lesson_id": first_lesson.id if first_lesson else None,
            "next_lesson_id": resume.id if resume else None,
            "next_lesson_title": resume.title if resume else None,
            "learn_url": (f"/quiz/lesson/{resume.id}" if resume.lesson_type.value == "QUIZ"
                          else f"/learn/{resume.id}") if resume else f"/courses/{c.id}",
        })

    if sort == "rating":
        result.sort(key=lambda x: (x["rating"], x["enrollment_count"]), reverse=True)
    elif sort == "duration":
        result.sort(key=lambda x: x["duration_hours"], reverse=True)
    elif sort == "newest":
        result.sort(key=lambda x: x["id"], reverse=True)
    else:
        result.sort(key=lambda x: (x["enrollment_count"], x["id"]), reverse=True)

    return result


@router.get("/{slug}")
def get_course_detail(
    slug: str,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """
    Lấy thông tin chi tiết khóa học kèm Syllabus từng Tuần và tiến độ thực tế của học viên.
    """
    repo = CourseRepository(db)
    course = None
    if slug.isdigit():
        course = repo.get_course_by_id(int(slug))

    if not course:
        course = repo.get_course_by_slug(slug)

    if not course:
        raise HTTPException(status_code=404, detail="Không tìm thấy khóa học")

    real_enrolled_count = (
        db.query(func.count(Enrollment.id))
        .filter(
            Enrollment.course_id == course.id,
            Enrollment.status.in_(["ACTIVE", "COMPLETED"]),
        )
        .scalar()
        or 0
    )
    metrics = _compute_course_metrics(course, int(real_enrolled_count))

    total_modules = (
        db.query(func.count(CourseModule.id))
        .filter(CourseModule.course_id == course.id)
        .scalar()
        or (len(course.modules) if hasattr(course, "modules") and course.modules else 0)
    )
    total_lessons = (
        db.query(func.count(Lesson.id))
        .join(CourseModule, Lesson.module_id == CourseModule.id)
        .filter(CourseModule.course_id == course.id)
        .scalar()
        or (sum(len(m.lessons) for m in course.modules) if hasattr(course, "modules") and course.modules else 0)
    )

    is_enrolled = False
    completed_lesson_ids = set()
    course_progress = {"progress_percent": 0.0, "is_completed": False}

    if current_user is not None:
        enrollment = (
            db.query(Enrollment)
            .filter(
                Enrollment.user_id == current_user.id,
                Enrollment.course_id == course.id,
                Enrollment.status.in_(["ACTIVE", "COMPLETED"]),
            )
            .first()
        )
        if enrollment is None and getattr(course, "is_free", False):
            enrollment = Enrollment(
                user_id=current_user.id,
                course_id=course.id,
                status="ACTIVE",
                progress_percent=0.0,
                enrolled_at=datetime.utcnow(),
            )
            db.add(enrollment)
            db.commit()
            db.refresh(enrollment)

        is_enrolled = enrollment is not None
        course_progress = CourseService.calculate_course_progress(db, current_user.id, course.id)
        completed_lesson_ids = set(course_progress["completed_lesson_ids"])
        if enrollment is not None and course_progress.get("progress_percent") is not None:
            if enrollment.progress_percent != float(course_progress["progress_percent"]):
                enrollment.progress_percent = float(course_progress["progress_percent"])
                if course_progress.get("is_completed"):
                    enrollment.status = "COMPLETED"
                db.commit()

    vip_active = is_user_vip_active(current_user)
    preview_pairs = get_course_preview_lessons(course.id, db)
    preview_lesson_ids = {int(l.id) for l, _ in preview_pairs}
    preview_lessons = []
    for p_lesson, p_video in preview_pairs:
        v_meta = resolve_video_url_meta(p_video)
        preview_lessons.append({
            "id": p_lesson.id,
            "lesson_id": p_lesson.id,
            "title": p_lesson.title,
            "lesson_type": p_lesson.lesson_type.value if hasattr(p_lesson.lesson_type, "value") else str(p_lesson.lesson_type),
            "duration_seconds": p_lesson.duration_seconds or (p_video.duration_seconds if p_video else 0) or 0,
            "duration": f"{max(1, (p_lesson.duration_seconds or 0) // 60)} phút" if p_lesson.duration_seconds else "5 phút",
            "video_id": v_meta["video_id"],
            "video_url": v_meta["video_url"],
            "is_youtube": v_meta["is_youtube"],
            "youtube_url": v_meta["youtube_url"],
            "is_preview": True,
        })

    course_lesson_ids = [l.id for mod in course.modules for l in mod.lessons]
    quiz_by_lesson: Dict[int, int] = {}
    if course_lesson_ids:
        for q_id, l_id in db.query(Quiz.id, Quiz.lesson_id).filter(Quiz.lesson_id.in_(course_lesson_ids)).all():
            quiz_by_lesson.setdefault(int(l_id), int(q_id))

    syllabus = []
    for mod in course.modules:
        lessons_data = []
        mod_completed = 0
        for l in mod.lessons:
            l_done = int(l.id) in completed_lesson_ids
            if l_done:
                mod_completed += 1
            l_type_val = l.lesson_type.value if hasattr(l.lesson_type, "value") else str(l.lesson_type)
            l_quiz_id = quiz_by_lesson.get(int(l.id))
            lessons_data.append({
                "id": l.id,
                "lesson_order": l.lesson_order,
                "title": l.title,
                "lesson_type": l_type_val,
                "quiz_id": l_quiz_id,
                "duration_seconds": l.duration_seconds,
                "duration": f"{max(1, l.duration_seconds // 60)}m" if l.duration_seconds else "0m",
                "is_completed": l_done,
                "is_preview": int(l.id) in preview_lesson_ids,
            })

        mod_total = len(lessons_data)
        mod_progress = round((mod_completed / mod_total) * 100, 1) if mod_total > 0 else 0.0
        mod_seconds = sum(int(l.duration_seconds or 0) for l in mod.lessons)

        syllabus.append({
            "id": mod.id,
            "week_number": mod.week_number,
            "title": mod.title,
            "description": mod.description,
            "duration": f"{max(1, mod_seconds // 60)} phút" if mod_seconds else "0 phút",
            "progress": mod_progress,
            "lessons": lessons_data,
        })

    first_uncompleted = next(
        (l for mod in course.modules for l in mod.lessons if int(l.id) not in completed_lesson_ids),
        None,
    )
    resume_url = (
        f"/quiz/lesson/{first_uncompleted.id}"
        if first_uncompleted and first_uncompleted.lesson_type.value == "QUIZ"
        else f"/learn/{first_uncompleted.id}"
    ) if first_uncompleted else f"/courses/{course.id}"

    return {
        "id": course.id,
        "title": course.title,
        "slug": course.slug,
        "description": course.description,
        "level": course.level.value if hasattr(course.level, "value") else str(course.level),
        "thumbnail_url": course.thumbnail_url,
        "rating": metrics["rating"],
        "total_reviews": metrics["total_reviews"],
        "reviews_count": metrics["reviews_count"],
        "enrollment_count": metrics["enrollment_count"],
        "enrolled_count": metrics["enrolled_count"],
        "duration_hours": metrics["duration_hours"],
        "category": metrics["category"],
        "partner": metrics["partner"],
        "price": getattr(course, "price", 0) if getattr(course, "price", None) is not None else 0,
        "original_price": getattr(course, "original_price", 0) if getattr(course, "original_price", None) is not None else 0,
        "is_free": bool(getattr(course, "is_free", False)),
        "is_ai_course": bool(getattr(course, "is_ai_course", False)),
        "token_cost_per_query": getattr(course, "token_cost_per_query", 0) if getattr(course, "token_cost_per_query", None) is not None else 0,
        "instructor": {
            "name": course.instructor.full_name if (course.instructor and course.instructor.full_name) else "Ban Quản Trị Hệ Thống",
            "email": course.instructor.email if course.instructor else "",
        },
        "instructor_name": course.instructor.full_name if (course.instructor and course.instructor.full_name) else "Ban Quản Trị Hệ Thống",
        "total_modules": int(total_modules),
        "total_lessons": int(total_lessons),
        "modules": syllabus,
        "syllabus": syllabus,
        "quizzes": [{"id": qid, "lesson_id": lid} for lid, qid in quiz_by_lesson.items()],
        "next_lesson_id": first_uncompleted.id if first_uncompleted else None,
        "learn_url": resume_url,
        "preview_lessons": preview_lessons,
        "vip_unlocked": vip_active,
        "has_access": bool(is_enrolled or getattr(course, "is_free", False) or vip_active),
        "is_enrolled": is_enrolled,
        "progress": float(course_progress.get("progress_percent", 0.0)) if is_enrolled else 0.0,
        "is_completed": bool(course_progress.get("is_completed", False)) if is_enrolled else False,
    }


@router.get("/{slug}/syllabus")
def get_course_syllabus(
    slug: str,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
):
    """
    Lấy danh sách các Module và Bài học (Syllabus) của khóa học.
    """
    detail = get_course_detail(slug=slug, db=db, current_user=current_user)
    return detail.get("syllabus", [])


@router.post("/{course_id}/enroll")
def enroll_course(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Ghi danh học viên vào khóa học và lưu vào bảng Enrollments (hỗ trợ Free, PAID Order và trừ ví an toàn)."""
    repo = CourseRepository(db)
    course = repo.get_course_by_id(course_id)
    if not course:
        raise HTTPException(status_code=404, detail="Không tìm thấy khóa học để ghi danh.")

    existing_enrollment = (
        db.query(Enrollment)
        .filter(Enrollment.user_id == current_user.id, Enrollment.course_id == course.id)
        .first()
    )
    if existing_enrollment:
        return {
            "success": True,
            "already_enrolled": True,
            "enrollment_id": existing_enrollment.id,
            "course_id": course.id,
            "user_id": current_user.id,
            "is_free": bool(getattr(course, "is_free", False)),
            "is_ai_course": bool(getattr(course, "is_ai_course", False)),
            "token_cost_per_query": getattr(course, "token_cost_per_query", 5) or 5,
            "wallet_balance": getattr(current_user, "wallet_balance", 0),
            "ai_tokens": getattr(current_user, "ai_tokens", 500),
            "message": f"Học viên '{current_user.full_name}' đã ghi danh khóa '{course.title}'.",
        }

    is_free = bool(getattr(course, "is_free", False))
    price = getattr(course, "price", 490000) or 0
    debited_amount = 0
    created_order_code: Optional[str] = None
    now_dt = datetime.utcnow()

    if not is_free and price > 0:
        vip_active = is_user_vip_active(current_user)
        existing_paid = (
            db.query(Order)
            .filter(
                Order.user_id == current_user.id,
                Order.course_id == str(course.id),
                Order.status == OrderStatus.PAID,
            )
            .first()
        )

        if vip_active and not existing_paid:
            created_order_code = f"VIP-{getattr(current_user, 'vip_plan', None) or 'PASS'}"
            debited_amount = 0
        elif not existing_paid:
            locked_user = (
                db.query(User)
                .filter(User.id == current_user.id)
                .with_for_update()
                .first()
            )
            user_balance = (locked_user.wallet_balance if locked_user else current_user.wallet_balance) or 0
            if user_balance >= price:
                new_balance = user_balance - price
                if locked_user is not None:
                    locked_user.wallet_balance = new_balance
                else:
                    current_user.wallet_balance = new_balance

                order_code = f"NXLW-{uuid.uuid4().hex[:10].upper()}"
                created_order_code = order_code
                debited_amount = int(price)
                new_order = Order(
                    order_code=order_code,
                    user_id=current_user.id,
                    user_email=current_user.email,
                    user_name=current_user.full_name,
                    course_id=str(course.id),
                    course_title=course.title,
                    amount=price,
                    currency="VND",
                    status=OrderStatus.PAID,
                    payment_method="WALLET",
                    paid_at=now_dt,
                    created_at=now_dt,
                    updated_at=now_dt,
                )
                db.add(new_order)

                tokens_now = (locked_user.ai_tokens if locked_user else current_user.ai_tokens) or 0
                db.add(
                    WalletTransaction(
                        user_id=current_user.id,
                        tx_type="COURSE_PURCHASE",
                        amount_vnd=-debited_amount,
                        tokens_delta=0,
                        balance_after=new_balance,
                        tokens_after=tokens_now,
                        reference_code=order_code,
                        description=f"Ghi danh khóa học bằng ví: {course.title}",
                        status="COMPLETED",
                        created_at=now_dt,
                    )
                )
                db.add(
                    AuditLog(
                        user_id=current_user.id,
                        action="COURSE_ENROLL_WALLET",
                        details={
                            "order_code": order_code,
                            "course_id": course.id,
                            "amount_vnd": debited_amount,
                            "balance_after": new_balance,
                        },
                    )
                )
                db.flush()
            else:
                raise HTTPException(
                    status_code=402,
                    detail=f"Khóa học '{course.title}' là khóa học trả phí ({price:,} ₫). Số dư ví ({user_balance:,} ₫) không đủ, vui lòng nạp tiền vào ví hoặc thanh toán qua VietQR.",
                )

    enrollment = CourseService.ensure_enrollment(db, current_user.id, course.id, commit=True)
    sync_res = CourseService.sync_enrollment_and_rewards(
        db=db,
        user_id=current_user.id,
        course_id=course.id,
        activity_type="COURSE_ENROLL",
        metadata_json={
            "course_title": course.title,
            "is_free": is_free,
            "order_code": created_order_code,
            "amount_vnd": debited_amount,
        },
    )
    db.refresh(current_user)

    wallet_bal = current_user.wallet_balance if current_user.wallet_balance is not None else 0
    ai_tok = current_user.ai_tokens if current_user.ai_tokens is not None else 0

    record_and_push_notification(
        db,
        user_id=current_user.id,
        title="Ghi danh khóa học thành công",
        message=f"Bạn đã ghi danh thành công vào khóa học '{course.title}'.",
        notif_type="COURSE",
        link=f"/courses/{course.id}",
        commit=True,
    )

    event_hub.publish_user_sync(
        current_user.id,
        "WALLET_UPDATED",
        {
            "user_id": current_user.id,
            "wallet_balance": wallet_bal,
            "ai_tokens": ai_tok,
            "delta_vnd": -debited_amount,
            "tx_type": "COURSE_PURCHASE" if debited_amount > 0 else "ENROLL",
            "reference_code": created_order_code,
        },
    )

    if debited_amount > 0 and created_order_code:
        event_hub.publish_user_sync(
            current_user.id,
            "ORDER_PAID",
            {
                "order_code": created_order_code,
                "amount": debited_amount,
                "paid_amount": debited_amount,
                "status": "PAID",
                "course_id": str(course.id),
                "course_title": course.title,
                "is_topup": False,
                "payment_method": "WALLET",
                "paid_at": now_dt.replace(tzinfo=timezone.utc).isoformat(),
            },
        )
        event_hub.publish_admins_sync(
            "ADMIN_ORDER_UPDATE",
            {
                "order_code": created_order_code,
                "user_id": current_user.id,
                "user_email": current_user.email,
                "course_id": str(course.id),
                "course_title": course.title,
                "amount": debited_amount,
                "status": "PAID",
                "payment_method": "WALLET",
                "paid_at": now_dt.replace(tzinfo=timezone.utc).isoformat(),
            },
        )
        paid_revenue = int(
            db.query(func.coalesce(func.sum(Order.amount), 0))
            .filter(Order.status == OrderStatus.PAID)
            .scalar()
            or 0
        )
        paid_orders_cnt = (
            db.query(func.count(Order.id))
            .filter(Order.status == OrderStatus.PAID)
            .scalar()
            or 0
        )
        event_hub.publish_admins_sync(
            "ADMIN_STATS_UPDATED",
            {
                "total_revenue_vnd": paid_revenue,
                "paid_orders_count": paid_orders_cnt,
            },
        )

    event_hub.publish_admins_sync(
        "ADMIN_EVENT",
        {
            "kind": "COURSE_ENROLL",
            "user_id": current_user.id,
            "user_email": current_user.email,
            "course_id": course.id,
            "course_title": course.title,
            "amount_vnd": debited_amount,
            "order_code": created_order_code,
        },
    )

    event_hub.publish_topic_sync(
        "catalog",
        "CATALOG_UPDATED",
        {
            "action": "ENROLLMENT_INCREMENTED",
            "course_id": course.id,
            "title": course.title,
        },
    )

    return {
        "success": True,
        "already_enrolled": False,
        "enrollment_id": enrollment.id,
        "course_id": course.id,
        "user_id": current_user.id,
        "order_code": created_order_code,
        "is_free": is_free,
        "is_ai_course": bool(getattr(course, "is_ai_course", False)),
        "token_cost_per_query": getattr(course, "token_cost_per_query", 5) or 5,
        "wallet_balance": wallet_bal,
        "ai_tokens": ai_tok,
        "learning_streak": sync_res.get("learning_streak", 0),
        "message": f"Học viên '{current_user.full_name}' đã ghi danh thành công vào '{course.title}'.",
    }


@router.get("/{course_id}/progress")
def get_my_course_progress(
    course_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Lấy tỷ lệ phần trăm tiến độ học của học viên (yêu cầu ghi danh)."""
    course = db.query(Course).filter(Course.id == course_id).first()
    if not course:
        raise HTTPException(status_code=404, detail="Không tìm thấy khóa học.")

    is_admin = (
        getattr(current_user, "role", None) == UserRole.ADMIN
        or str(getattr(current_user, "role", "")).upper() == "ADMIN"
    )
    if not is_admin:
        enrollment = (
            db.query(Enrollment)
            .filter(
                Enrollment.user_id == current_user.id,
                Enrollment.course_id == course_id,
                Enrollment.status.in_(["ACTIVE", "COMPLETED"]),
            )
            .first()
        )
        if not enrollment:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Bạn cần đăng ký khóa học này để xem tiến độ.",
            )

    return CourseService.calculate_course_progress(db, current_user.id, course_id)

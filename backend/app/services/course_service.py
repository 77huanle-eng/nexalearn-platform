from datetime import date, datetime, timedelta, timezone
import logging
import uuid
from typing import Any, Dict, Optional, Tuple
from zoneinfo import ZoneInfo

from sqlalchemy import and_, func
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.realtime import event_hub, record_and_push_notification
from app.models.assessment import Certificate, Quiz, QuizSubmission
from app.models.course import Course, CourseModule, Enrollment, Lesson, LessonType
from app.models.platform_sync import LearningActivityEvent
from app.models.user import StudentProfile, User
from app.models.video import VideoProgress
from app.services.certificate_generator import CertificateGenerator

logger = logging.getLogger(__name__)


def _to_utc_date(dt: datetime) -> date:
    return (dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)).astimezone(ZoneInfo("Asia/Ho_Chi_Minh")).date()


class CourseService:
    @staticmethod
    def watch_seconds_by_course(db: Session, user_id: int, since=None) -> dict[int, int]:
        query = db.query(LearningActivityEvent.course_id, LearningActivityEvent.metadata_json).filter(
            LearningActivityEvent.user_id == user_id, LearningActivityEvent.event_type == "VIDEO_WATCH",
        )
        if since is not None:
            query = query.filter(LearningActivityEvent.created_at >= since)
        totals = {}
        for course_id, meta in query:
            totals[course_id] = totals.get(course_id, 0) + int((meta or {}).get("verified_seconds", 0))
        return totals

    @staticmethod
    def completion_dates(db: Session, user_id: int, lessons) -> dict[int, datetime]:
        """First recorded completion per lesson, including progress from earlier releases."""
        study_ids = [lesson.id for lesson in lessons if lesson.lesson_type != LessonType.QUIZ]
        quiz_ids = [lesson.id for lesson in lessons if lesson.lesson_type == LessonType.QUIZ]
        done = dict(db.query(VideoProgress.lesson_id, func.min(VideoProgress.updated_at)).filter(
            VideoProgress.user_id == user_id, VideoProgress.lesson_id.in_(study_ids),
            VideoProgress.is_completed.is_(True),
        ).group_by(VideoProgress.lesson_id).all()) if study_ids else {}
        if quiz_ids:
            required = {}
            for lesson_id, first_pass in db.query(Quiz.lesson_id, func.min(QuizSubmission.submitted_at)).outerjoin(
                QuizSubmission, and_(QuizSubmission.quiz_id == Quiz.id, QuizSubmission.user_id == user_id,
                                     QuizSubmission.is_passed.is_(True)),
            ).filter(Quiz.lesson_id.in_(quiz_ids)).group_by(Quiz.lesson_id, Quiz.id):
                required.setdefault(lesson_id, []).append(first_pass)
            for lesson_id, passes in required.items():
                if all(passes):
                    done[lesson_id] = max(passes)
        return done

    @staticmethod
    def calculate_course_progress(db: Session, user_id: int, course_id: int) -> Dict[str, Any]:
        """Tính toán tỷ lệ phần trăm hoàn thành khóa học thực tế từ VideoProgress + QuizSubmission đạt."""
        lessons = (
            db.query(Lesson.id, Lesson.lesson_type)
            .join(CourseModule, Lesson.module_id == CourseModule.id)
            .filter(CourseModule.course_id == course_id)
            .all()
        )
        total_lessons = len(lessons)
        if not total_lessons:
            return {"course_id": course_id, "total_lessons": 0, "completed_lessons": 0,
                    "completed_lesson_ids": [], "progress_percent": 0.0, "is_completed": False}

        completed_ids = CourseService.completion_dates(db, user_id, lessons)
        completed_count = len(completed_ids)
        progress_percent = round((completed_count / total_lessons) * 100, 1)
        is_completed = completed_count >= total_lessons

        return {
            "course_id": course_id,
            "total_lessons": total_lessons,
            "completed_lessons": completed_count,
            "completed_lesson_ids": sorted(completed_ids),
            "progress_percent": progress_percent,
            "is_completed": is_completed,
        }

    @staticmethod
    def ensure_enrollment(
        db: Session,
        user_id: int,
        course_id: int,
        status: str = "ACTIVE",
        commit: bool = True,
    ) -> Enrollment:
        """Tạo hoặc trả về bản ghi Enrollment trong MySQL (idempotent)."""
        existing = (
            db.query(Enrollment)
            .filter(Enrollment.user_id == user_id, Enrollment.course_id == course_id)
            .first()
        )
        if existing:
            return existing

        enrollment = Enrollment(
            user_id=user_id,
            course_id=course_id,
            status=status,
            progress_percent=0.0,
        )
        db.add(enrollment)
        try:
            if commit:
                db.commit()
                db.refresh(enrollment)
            else:
                db.flush()
            return enrollment
        except IntegrityError:
            db.rollback()
            existing = (
                db.query(Enrollment)
                .filter(Enrollment.user_id == user_id, Enrollment.course_id == course_id)
                .first()
            )
            if existing:
                return existing
            raise

    @staticmethod
    def has_passed_course_exam(db: Session, user_id: int, course_id: int) -> bool:
        """Kiểm tra học viên đã hoàn thành toàn bộ bài kiểm tra bắt buộc của khóa học."""
        course_quizzes = (
            db.query(Quiz.id)
            .join(Lesson, Quiz.lesson_id == Lesson.id)
            .join(CourseModule, Lesson.module_id == CourseModule.id)
            .filter(CourseModule.course_id == course_id)
            .all()
        )
        if not course_quizzes:
            return False

        quiz_ids = [q[0] for q in course_quizzes]
        passed_quiz_ids = {
            row[0]
            for row in db.query(QuizSubmission.quiz_id)
            .filter(
                QuizSubmission.quiz_id.in_(quiz_ids),
                QuizSubmission.user_id == user_id,
                QuizSubmission.is_passed == True,
            )
            .distinct()
            .all()
        }
        return len(passed_quiz_ids) == len(quiz_ids)

    @staticmethod
    def _issue_certificate_with_status(
        db: Session,
        user_id: int,
        course_id: int,
        student_name: Optional[str] = None,
        course_title: Optional[str] = None,
        passed_final_exam: bool = False,
    ) -> Tuple[Optional[Certificate], bool]:
        """Cấp chứng chỉ PDF nếu đủ điều kiện; trả về (Certificate | None, newly_created)."""
        db.query(User.id).filter(User.id == user_id).with_for_update().one()
        existing = (
            db.query(Certificate)
            .filter(
                Certificate.user_id == user_id,
                Certificate.course_id == course_id,
            )
            .with_for_update()
            .first()
        )
        if existing:
            return existing, False

        enrollment = (
            db.query(Enrollment)
            .filter(
                Enrollment.user_id == user_id,
                Enrollment.course_id == course_id,
                Enrollment.status.in_(["ACTIVE", "COMPLETED"]),
            )
            .first()
        )
        if not enrollment:
            logger.warning(
                f"[CourseService] Hoc vien #{user_id} chua dang ky khoa hoc #{course_id}; khong cap chung chi."
            )
            return None, False

        progress = CourseService.calculate_course_progress(db, user_id, course_id)
        if not progress["is_completed"]:
            logger.info(
                f"[CourseService] Hoc vien #{user_id} chua du dieu kien cap chung chi cho khoa #{course_id} (tien do: {progress.get('progress_percent')}%, is_completed: {progress.get('is_completed')})."
            )
            return None, False

        if not student_name:
            user = db.query(User).filter(User.id == user_id).first()
            student_name = (user.full_name or user.email) if user else f"Learner #{user_id}"

        if not course_title:
            course = db.query(Course).filter(Course.id == course_id).first()
            course_title = course.title if course else f"Course #{course_id}"

        cert_code = f"NEXA-{uuid.uuid4().hex.upper()}"
        pdf_path = CertificateGenerator.generate_pdf(
            student_name=student_name,
            course_title=course_title,
            cert_code=cert_code,
        )

        cert = Certificate(
            user_id=user_id,
            course_id=course_id,
            certificate_code=cert_code,
            pdf_file_path=pdf_path,
        )
        db.add(cert)
        db.commit()
        db.refresh(cert)
        logger.info(f"[+] Da cap chung chi {cert_code} cho hoc vien #{user_id}")
        return cert, True

    @staticmethod
    def issue_certificate_if_eligible(
        db: Session,
        user_id: int,
        course_id: int,
        student_name: Optional[str] = None,
        course_title: Optional[str] = None,
        passed_final_exam: bool = False,
    ) -> Optional[Certificate]:
        """Cấp chứng chỉ tốt nghiệp PDF nếu học viên đã hoàn thành 100% khóa học hoặc vượt qua bài thi."""
        cert, _ = CourseService._issue_certificate_with_status(
            db=db,
            user_id=user_id,
            course_id=course_id,
            student_name=student_name,
            course_title=course_title,
            passed_final_exam=passed_final_exam,
        )
        return cert

    @staticmethod
    def compute_user_streak(db: Session, user_id: int) -> Dict[str, Any]:
        """Tính chuỗi ngày học liên tiếp (UTC) và tổng số ngày hoạt động từ learning_activity_events."""
        rows = (
            db.query(LearningActivityEvent.created_at)
            .filter(LearningActivityEvent.user_id == user_id,
                    LearningActivityEvent.event_type.in_(["VIDEO_WATCH", "LESSON_COMPLETE", "QUIZ_PASS"]))
            .all()
        )
        active_dates_set = {_to_utc_date(row[0]) for row in rows if row[0] is not None}
        total_active_days = len(active_dates_set)

        today_utc = datetime.now(ZoneInfo("Asia/Ho_Chi_Minh")).date()
        cursor: Optional[date] = None
        if today_utc in active_dates_set:
            cursor = today_utc
        elif (today_utc - timedelta(days=1)) in active_dates_set:
            cursor = today_utc - timedelta(days=1)

        current_streak = 0
        while cursor is not None and cursor in active_dates_set:
            current_streak += 1
            cursor = cursor - timedelta(days=1)

        return {
            "current_streak": current_streak,
            "total_active_days": total_active_days,
            "active_dates": sorted([d.isoformat() for d in active_dates_set], reverse=True),
        }

    @staticmethod
    def compute_user_skill_score(
        db: Session,
        user_id: int,
        current_streak: int = 0,
    ) -> float:
        """Tính điểm kỹ năng tổng hợp thực tế từ tiến độ khóa học, điểm quiz và chứng chỉ."""
        enroll_rows = (
            db.query(Enrollment.progress_percent)
            .filter(Enrollment.user_id == user_id)
            .all()
        )
        avg_progress = (
            sum(float(r[0] or 0.0) for r in enroll_rows) / len(enroll_rows)
            if enroll_rows
            else 0.0
        )

        quiz_rows = (
            db.query(QuizSubmission.score_percent)
            .filter(QuizSubmission.user_id == user_id)
            .all()
        )
        avg_quiz = (
            sum(float(r[0] or 0.0) for r in quiz_rows) / len(quiz_rows)
            if quiz_rows
            else None
        )

        valid_enrolled_course_ids = [
            row[0]
            for row in db.query(Enrollment.course_id)
            .filter(
                Enrollment.user_id == user_id,
                Enrollment.status.in_(["ACTIVE", "COMPLETED"]),
            )
            .all()
        ]

        cert_count = (
            db.query(Certificate.id)
            .filter(
                Certificate.user_id == user_id,
                Certificate.course_id.in_(valid_enrolled_course_ids)
                if valid_enrolled_course_ids
                else False,
            )
            .count()
        )

        if avg_quiz is not None:
            raw_score = (
                0.45 * avg_quiz
                + 0.40 * avg_progress
                + min(15.0, cert_count * 5.0 + min(5.0, float(current_streak)))
            )
        else:
            raw_score = (
                0.75 * avg_progress
                + min(25.0, cert_count * 10.0 + min(10.0, float(current_streak) * 2.0))
            )
        return round(min(100.0, max(0.0, raw_score)), 2)

    @staticmethod
    def sync_enrollment_and_rewards(
        db: Session,
        user_id: int,
        course_id: Optional[int],
        activity_type: str = "LESSON_COMPLETE",
        lesson_id: Optional[int] = None,
        score: Optional[float] = None,
        metadata_json: Optional[Dict[str, Any]] = None,
        passed_final_exam: bool = False,
    ) -> Dict[str, Any]:
        """
        Đồng bộ tiến độ Enrollment, cấp chứng chỉ nếu đủ điều kiện, ghi nhận LearningActivityEvent,
        tính lại learning_streak & skill_score trên StudentProfile và phát sự kiện realtime.
        """
        enrollment: Optional[Enrollment] = None
        progress: Optional[Dict[str, Any]] = None

        if course_id is not None:
            enrollment = (
                db.query(Enrollment)
                .filter(
                    Enrollment.user_id == user_id,
                    Enrollment.course_id == course_id,
                    Enrollment.status.in_(["ACTIVE", "COMPLETED"]),
                )
                .first()
            )
            if enrollment is None:
                return None

            progress = CourseService.calculate_course_progress(db, user_id, course_id)
            enrollment.progress_percent = float(progress["progress_percent"])
            if progress["is_completed"] or progress["progress_percent"] >= 100.0:
                enrollment.status = "COMPLETED"
            enrollment.updated_at = datetime.utcnow()

        activity = LearningActivityEvent(
            user_id=user_id,
            event_type=activity_type,
            course_id=course_id,
            lesson_id=lesson_id,
            score=score,
            metadata_json=metadata_json,
            created_at=datetime.utcnow(),
        )
        db.add(activity)
        db.flush()

        streak_info = CourseService.compute_user_streak(db, user_id)
        skill_score = CourseService.compute_user_skill_score(
            db, user_id, current_streak=streak_info["current_streak"]
        )

        profile = db.query(StudentProfile).filter(StudentProfile.user_id == user_id).first()
        if not profile:
            profile = StudentProfile(
                user_id=user_id,
                learner_id=f"LRN-{user_id:06d}",
            )
            db.add(profile)
        profile.learning_streak = streak_info["current_streak"]
        profile.skill_score = skill_score
        db.commit()

        cert: Optional[Certificate] = None
        newly_issued = False
        if course_id is not None:
            user = db.query(User).filter(User.id == user_id).first()
            course = db.query(Course).filter(Course.id == course_id).first()
            student_name = (user.full_name or user.email) if user else None
            course_title = course.title if course else None
            cert, newly_issued = CourseService._issue_certificate_with_status(
                db=db,
                user_id=user_id,
                course_id=course_id,
                student_name=student_name,
                course_title=course_title,
                passed_final_exam=passed_final_exam,
            )
            if newly_issued and cert is not None:
                skill_score = CourseService.compute_user_skill_score(
                    db, user_id, current_streak=streak_info["current_streak"]
                )
                profile.skill_score = skill_score
                db.commit()

                cert_payload = {
                    "certificate_id": cert.id,
                    "certificate_code": cert.certificate_code,
                    "course_id": course_id,
                    "course_title": course_title or f"Course #{course_id}",
                    "pdf_url": f"/api/v1/quizzes/certificate/{cert.id}/download",
                    "issued_at": cert.issued_at.isoformat() if cert.issued_at else None,
                }
                record_and_push_notification(
                    db,
                    user_id=user_id,
                    title="Chúc mừng! Chứng chỉ khóa học đã sẵn sàng",
                    message=(
                        f"Bạn đã được cấp chứng chỉ {cert.certificate_code} "
                        f"cho khóa học '{cert_payload['course_title']}'."
                    ),
                    notif_type="CERTIFICATE",
                    link=cert_payload["pdf_url"],
                    event_type="CERTIFICATE_ISSUED",
                    payload=cert_payload,
                    commit=True,
                )

        if enrollment is not None and progress is not None:
            event_hub.publish_user_sync(
                user_id,
                "ENROLLMENT_UPDATED",
                {
                    "user_id": user_id,
                    "course_id": course_id,
                    "enrollment_id": enrollment.id,
                    "status": enrollment.status,
                    "progress_percent": float(enrollment.progress_percent),
                    "completed_lessons": progress["completed_lessons"],
                    "total_lessons": progress["total_lessons"],
                    "is_completed": progress["is_completed"],
                    "lesson_id": lesson_id,
                },
            )

        event_hub.publish_user_sync(
            user_id,
            "STREAK_UPDATED",
            {
                "user_id": user_id,
                "current_streak": streak_info["current_streak"],
                "learning_streak": streak_info["current_streak"],
                "total_active_days": streak_info["total_active_days"],
                "activity_type": activity_type,
                "course_id": course_id,
                "lesson_id": lesson_id,
            },
        )
        event_hub.publish_user_sync(
            user_id,
            "PROFILE_UPDATED",
            {
                "user_id": user_id,
                "learning_streak": streak_info["current_streak"],
                "skill_score": float(profile.skill_score),
            },
        )

        return {
            "enrollment": enrollment,
            "progress": progress,
            "certificate": cert,
            "certificate_newly_issued": newly_issued,
            "learning_streak": streak_info["current_streak"],
            "total_active_days": streak_info["total_active_days"],
            "skill_score": float(profile.skill_score),
            "activity_event_id": activity.id,
        }

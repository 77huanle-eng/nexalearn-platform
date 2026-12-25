from typing import List, Optional
from sqlalchemy import func, or_
from sqlalchemy.orm import Session
from app.models.course import Course, Enrollment, Lesson
from app.models.user import User
from app.models.video import VideoProgress, VideoNote
from app.models.assessment import Quiz, QuizSubmission


class CourseRepository:
    def __init__(self, db: Session):
        self.db = db

    def list_published_courses(
        self, skip: int = 0, limit: int = 20, search: Optional[str] = None,
        enrolled_user_id: Optional[int] = None,
    ) -> List[Course]:
        query = self.db.query(Course)
        if enrolled_user_id is not None:
            query = query.join(Enrollment).filter(
                Enrollment.user_id == enrolled_user_id,
                Enrollment.status.in_(["ACTIVE", "COMPLETED"]),
            ).order_by(Enrollment.updated_at.desc(), Course.id.desc())
        else:
            query = query.filter(Course.is_published.is_(True)).order_by(Course.id.desc())
        if keyword := (search or "").strip().lower():
            query = query.outerjoin(User, Course.instructor_id == User.id).filter(or_(
                func.lower(Course.title).contains(keyword, autoescape=True),
                func.lower(Course.description).contains(keyword, autoescape=True),
                func.lower(Course.category).contains(keyword, autoescape=True),
                func.lower(User.full_name).contains(keyword, autoescape=True),
            ))
        return query.offset(skip).limit(limit).all()

    def get_course_by_slug(self, slug: str) -> Optional[Course]:
        return self.db.query(Course).filter(Course.slug == slug).first()

    def get_course_by_id(self, course_id: int) -> Optional[Course]:
        return self.db.query(Course).filter(Course.id == course_id).first()

    def get_lesson_by_id(self, lesson_id: int) -> Optional[Lesson]:
        return self.db.query(Lesson).filter(Lesson.id == lesson_id).first()

    def update_video_progress(self, user_id: int, lesson_id: int, position: int, completed: bool = False) -> VideoProgress:
        progress = self.db.query(VideoProgress).filter(
            VideoProgress.user_id == user_id,
            VideoProgress.lesson_id == lesson_id
        ).first()

        if not progress:
            progress = VideoProgress(
                user_id=user_id,
                lesson_id=lesson_id,
                last_position_seconds=position,
                is_completed=completed
            )
            self.db.add(progress)
        else:
            progress.last_position_seconds = position
            if completed:
                progress.is_completed = True

        self.db.commit()
        self.db.refresh(progress)
        return progress

    def add_video_note(self, user_id: int, lesson_id: int, timestamp: int, content: str) -> VideoNote:
        note = VideoNote(
            user_id=user_id,
            lesson_id=lesson_id,
            timestamp_seconds=timestamp,
            content=content
        )
        self.db.add(note)
        self.db.commit()
        self.db.refresh(note)
        return note

    def get_lesson_notes(self, user_id: int, lesson_id: int) -> List[VideoNote]:
        return (
            self.db.query(VideoNote)
            .filter(VideoNote.user_id == user_id, VideoNote.lesson_id == lesson_id)
            .order_by(VideoNote.timestamp_seconds)
            .all()
        )

    def get_quiz_by_lesson(self, lesson_id: int) -> Optional[Quiz]:
        return self.db.query(Quiz).filter(Quiz.lesson_id == lesson_id).first()

    def save_quiz_submission(self, quiz_id: int, user_id: int, score: float, passed: bool) -> QuizSubmission:
        sub = QuizSubmission(
            quiz_id=quiz_id,
            user_id=user_id,
            score_percent=score,
            is_passed=passed
        )
        self.db.add(sub)
        self.db.commit()
        self.db.refresh(sub)
        return sub

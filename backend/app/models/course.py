from datetime import datetime
import enum
from sqlalchemy import Column, String, Text, Integer, Float, Boolean, DateTime, Enum, ForeignKey, JSON, UniqueConstraint
from sqlalchemy.dialects.mysql import BIGINT, LONGTEXT
from sqlalchemy.orm import relationship
from app.db.base import Base


class CourseLevel(str, enum.Enum):
    BEGINNER = "BEGINNER"
    INTERMEDIATE = "INTERMEDIATE"
    ADVANCED = "ADVANCED"


class LessonType(str, enum.Enum):
    VIDEO = "VIDEO"
    READING = "READING"
    QUIZ = "QUIZ"


class Course(Base):
    __tablename__ = "courses"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    title = Column(String(255), nullable=False)
    slug = Column(String(255), unique=True, nullable=False, index=True)
    description = Column(Text, nullable=True)
    category = Column(String(100), default="AI & Machine Learning", nullable=True)
    instructor_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="RESTRICT", onupdate="CASCADE"),
        nullable=False,
    )
    thumbnail_url = Column(String(500), nullable=True)
    level = Column(Enum(CourseLevel), default=CourseLevel.BEGINNER, nullable=False)
    is_published = Column(Boolean, default=True, nullable=False)
    price = Column(Integer, default=490000, nullable=False)
    original_price = Column(Integer, default=1200000, nullable=False)
    is_free = Column(Boolean, default=False, nullable=False)
    is_ai_course = Column(Boolean, default=False, nullable=False)
    token_cost_per_query = Column(Integer, default=5, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    instructor = relationship("User", back_populates="taught_courses")
    modules = relationship("CourseModule", back_populates="course", cascade="all, delete-orphan", order_by="CourseModule.week_number")
    certificates = relationship("Certificate", back_populates="course", cascade="all, delete-orphan")
    enrollments = relationship("Enrollment", back_populates="course", cascade="all, delete-orphan")


class CourseModule(Base):
    __tablename__ = "course_modules"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    course_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("courses.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    week_number = Column(Integer, nullable=False)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)

    course = relationship("Course", back_populates="modules")
    lessons = relationship("Lesson", back_populates="module", cascade="all, delete-orphan", order_by="Lesson.lesson_order")


class Lesson(Base):
    __tablename__ = "lessons"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    module_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("course_modules.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    lesson_order = Column(Integer, nullable=False)
    title = Column(String(255), nullable=False)
    lesson_type = Column(Enum(LessonType), default=LessonType.VIDEO, nullable=False)
    content = Column(LONGTEXT, nullable=True)
    duration_seconds = Column(Integer, default=0, nullable=False)

    module = relationship("CourseModule", back_populates="lessons")
    video_asset = relationship("VideoAsset", back_populates="lesson", uselist=False, cascade="all, delete-orphan")
    quizzes = relationship("Quiz", back_populates="lesson", cascade="all, delete-orphan")
    progresses = relationship("VideoProgress", back_populates="lesson", cascade="all, delete-orphan")
    notes = relationship("VideoNote", back_populates="lesson", cascade="all, delete-orphan")


class InterviewQuestion(Base):
    __tablename__ = "interview_questions"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    course_id = Column(BIGINT(unsigned=True), nullable=True)
    lesson_id = Column(BIGINT(unsigned=True), nullable=True)
    role = Column(String(100), default="AI & Machine Learning Engineer", nullable=True)
    topic = Column(String(255), nullable=True)
    difficulty = Column(String(50), default="Mid", nullable=True)
    question = Column(Text, nullable=False)
    key_points_expected = Column(JSON, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class Enrollment(Base):
    __tablename__ = "enrollments"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    course_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("courses.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    status = Column(String(50), default="ACTIVE", nullable=False)
    progress_percent = Column(Float, default=0.0, nullable=False)
    enrolled_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    __table_args__ = (
        UniqueConstraint("user_id", "course_id", name="uq_enrollment_user_course"),
    )

    user = relationship("User")
    course = relationship("Course", back_populates="enrollments")


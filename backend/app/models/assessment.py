from datetime import datetime
from sqlalchemy import Column, String, Text, Integer, Boolean, Numeric, DateTime, ForeignKey, JSON
from sqlalchemy.dialects.mysql import BIGINT
from sqlalchemy.orm import relationship
from app.db.base import Base


class Quiz(Base):
    __tablename__ = "quizzes"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    lesson_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("lessons.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
    )
    title = Column(String(255), nullable=False)
    passing_score_percent = Column(Integer, default=80, nullable=False)

    lesson = relationship("Lesson", back_populates="quizzes")
    questions = relationship("QuizQuestion", back_populates="quiz", cascade="all, delete-orphan")
    submissions = relationship("QuizSubmission", back_populates="quiz", cascade="all, delete-orphan")


class QuizQuestion(Base):
    __tablename__ = "quiz_questions"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    quiz_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("quizzes.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
    )
    question_text = Column(Text, nullable=False)
    options = Column(JSON, nullable=False) # Mảng 4 phương án
    correct_option_index = Column(Integer, nullable=False)
    explanation = Column(Text, nullable=True)

    quiz = relationship("Quiz", back_populates="questions")


class QuizSubmission(Base):
    __tablename__ = "quiz_submissions"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    quiz_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("quizzes.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
    )
    user_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
    )
    score_percent = Column(Numeric(5, 2), nullable=False)
    is_passed = Column(Boolean, nullable=False)
    submitted_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    quiz = relationship("Quiz", back_populates="submissions")
    user = relationship("User", back_populates="quiz_submissions")


class Certificate(Base):
    __tablename__ = "certificates"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
    )
    course_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("courses.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
    )
    certificate_code = Column(String(100), unique=True, nullable=False)
    pdf_file_path = Column(String(1000), nullable=False)
    issued_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    user = relationship("User", back_populates="certificates")
    course = relationship("Course", back_populates="certificates")

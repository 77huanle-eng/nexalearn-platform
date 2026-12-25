from datetime import datetime, date
import enum
from sqlalchemy import Column, String, Integer, Boolean, DateTime, Date, Enum, ForeignKey, Numeric, JSON, Text
from sqlalchemy.dialects.mysql import BIGINT, MEDIUMTEXT
from sqlalchemy.orm import relationship
from app.db.base import Base


class UserRole(str, enum.Enum):
    ADMIN = "ADMIN"
    INSTRUCTOR = "INSTRUCTOR"
    STUDENT = "STUDENT"
    USER = "USER"


class Role(Base):
    __tablename__ = "roles"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    name = Column(String(50), unique=True, nullable=False)
    description = Column(String(255), nullable=True)


class User(Base):
    __tablename__ = "users"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    hashed_password = Column(String(255), nullable=False)
    full_name = Column(String(150), nullable=False)
    role = Column(Enum(UserRole), default=UserRole.STUDENT, nullable=False, index=True)
    daily_quota = Column(Integer, default=10, nullable=False)
    used_quota = Column(Integer, default=0, nullable=False)
    wallet_balance = Column(BIGINT, default=0, nullable=False)
    ai_tokens = Column(Integer, default=500, nullable=False)
    vip_plan = Column(String(50), nullable=True)
    vip_expires_at = Column(DateTime, nullable=True)
    totp_secret = Column(String(64), nullable=True)
    totp_enabled = Column(Boolean, default=False, nullable=False)
    timezone = Column(String(64), default="Asia/Ho_Chi_Minh", nullable=False)
    sound_enabled = Column(Boolean, default=True, nullable=False)
    linked_accounts_json = Column(JSON, nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    auth_session_version = Column(Integer, default=0, server_default="0", nullable=False)
    email_verified_at = Column(DateTime, nullable=True)
    email_verification_sent_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    # Relationships
    tasks = relationship("Task", back_populates="user", cascade="all, delete-orphan")
    approvals = relationship("Approval", back_populates="user")
    audit_logs = relationship("AuditLog", back_populates="user")
    quotas = relationship("UsageQuota", back_populates="user", cascade="all, delete-orphan")
    taught_courses = relationship("Course", back_populates="instructor")
    video_progresses = relationship("VideoProgress", back_populates="user", cascade="all, delete-orphan")
    video_notes = relationship("VideoNote", back_populates="user", cascade="all, delete-orphan")
    quiz_submissions = relationship("QuizSubmission", back_populates="user", cascade="all, delete-orphan")
    certificates = relationship("Certificate", back_populates="user", cascade="all, delete-orphan")
    profile = relationship("StudentProfile", back_populates="user", uselist=False, cascade="all, delete-orphan")


class StudentProfile(Base):
    __tablename__ = "student_profiles"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE", onupdate="CASCADE"),
        unique=True,
        nullable=False,
    )
    avatar_url = Column(Text().with_variant(MEDIUMTEXT, "mysql"), nullable=True)
    learner_id = Column(String(50), default="", nullable=False)
    headline = Column(String(150), default="", nullable=False)
    learning_track = Column(String(150), default="", nullable=False)
    organization = Column(String(255), default="", nullable=True)
    experience_level = Column(String(50), default="", nullable=False)
    skill_score = Column(Numeric(5, 2), default=0.0, nullable=False)
    learning_streak = Column(Integer, default=0, nullable=False)
    phone = Column(String(50), default="", nullable=False)
    zalo_phone = Column(String(50), default="", nullable=False)
    zalo_linked = Column(Boolean, default=False, nullable=False)
    backup_email = Column(String(255), default="", nullable=False)
    address = Column(String(255), default="", nullable=False)
    github = Column(String(255), default="", nullable=False)
    linkedin = Column(String(255), default="", nullable=False)
    portfolio = Column(String(255), default="", nullable=False)
    skills = Column(JSON, nullable=True)
    projects = Column(JSON, nullable=True)
    radar_skills = Column(JSON, nullable=True)
    learning_rhythm = Column(JSON, nullable=True)
    learning_goals_json = Column(JSON, nullable=True)
    bookmarks_json = Column(JSON, nullable=True)
    notify_zalo = Column(Boolean, default=False, nullable=False)
    notify_email = Column(Boolean, default=True, nullable=False)
    notify_exam_schedule = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    user = relationship("User", back_populates="profile")


class UsageQuota(Base):
    __tablename__ = "usage_quotas"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    quota_date = Column(Date, default=date.today, nullable=False)
    daily_limit = Column(Integer, default=10, nullable=False)
    used_count = Column(Integer, default=0, nullable=False)
    reset_at = Column(DateTime, nullable=True)

    user = relationship("User", back_populates="quotas")

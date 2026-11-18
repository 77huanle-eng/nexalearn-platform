"""
Platform Sync & Realtime ORM Models:
Notifications, Wallet ledger, Sandbox submissions/groups/contests,
Study rooms (Watch Party + chat + participants), Degree inquiries & webinars,
and LearningActivityEvent history.
"""
from datetime import datetime
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    Numeric,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.dialects.mysql import BIGINT
from sqlalchemy.orm import relationship

from app.db.base import Base


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    title = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    type = Column(String(50), default="SYSTEM", nullable=False, index=True)
    link = Column(String(500), nullable=True)
    is_read = Column(Boolean, default=False, nullable=False, index=True)
    meta_json = Column(JSON, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)

    user = relationship("User")


class WalletTransaction(Base):
    __tablename__ = "wallet_transactions"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    tx_type = Column(String(50), nullable=False, index=True)
    amount_vnd = Column(Integer, default=0, nullable=False)
    tokens_delta = Column(Integer, default=0, nullable=False)
    balance_after = Column(BIGINT, default=0, nullable=False)
    tokens_after = Column(Integer, default=0, nullable=False)
    reference_code = Column(String(128), nullable=True, index=True)
    description = Column(String(500), nullable=True)
    status = Column(String(32), default="COMPLETED", nullable=False, index=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)

    user = relationship("User")


class SandboxSubmission(Base):
    __tablename__ = "sandbox_submissions"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    problem_id = Column(String(100), nullable=False, index=True)
    problem_title = Column(String(255), nullable=False)
    language = Column(String(32), default="python", nullable=False)
    code = Column(Text, nullable=False)
    verdict = Column(String(32), default="PENDING", nullable=False, index=True)
    passed_tests = Column(Integer, default=0, nullable=False)
    total_tests = Column(Integer, default=0, nullable=False)
    runtime_ms = Column(Integer, default=0, nullable=False)
    score_awarded = Column(Integer, default=0, nullable=False)
    output = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)

    user = relationship("User")


class SandboxStudyGroup(Base):
    __tablename__ = "sandbox_study_groups"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    name = Column(String(150), nullable=False)
    description = Column(Text, nullable=True)
    topic = Column(String(100), default="Algorithms", nullable=False)
    invite_code = Column(String(32), unique=True, nullable=False, index=True)
    owner_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    max_members = Column(Integer, default=50, nullable=False)
    is_public = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    owner = relationship("User")
    members = relationship("SandboxGroupMember", back_populates="group", cascade="all, delete-orphan")


class SandboxGroupMember(Base):
    __tablename__ = "sandbox_group_members"
    __table_args__ = (
        UniqueConstraint("group_id", "user_id", name="uq_sandbox_group_member"),
    )

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    group_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("sandbox_study_groups.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    role = Column(String(32), default="MEMBER", nullable=False)
    joined_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    group = relationship("SandboxStudyGroup", back_populates="members")
    user = relationship("User")


class SandboxContest(Base):
    __tablename__ = "sandbox_contests"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    slug = Column(String(100), unique=True, nullable=False, index=True)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    difficulty = Column(String(32), default="INTERMEDIATE", nullable=False)
    status = Column(String(32), default="UPCOMING", nullable=False, index=True)
    starts_at = Column(DateTime, nullable=True)
    ends_at = Column(DateTime, nullable=True)
    prize_tokens = Column(Integer, default=500, nullable=False)
    problems_json = Column(JSON, nullable=True)
    created_by = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="SET NULL", onupdate="CASCADE"),
        nullable=True,
    )
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    registrations = relationship(
        "SandboxContestRegistration",
        back_populates="contest",
        cascade="all, delete-orphan",
    )


class SandboxContestRegistration(Base):
    __tablename__ = "sandbox_contest_registrations"
    __table_args__ = (
        UniqueConstraint("contest_id", "user_id", name="uq_sandbox_contest_reg"),
    )

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    contest_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("sandbox_contests.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    score = Column(Integer, default=0, nullable=False)
    rank = Column(Integer, nullable=True)
    registered_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    contest = relationship("SandboxContest", back_populates="registrations")
    user = relationship("User")


class StudyRoom(Base):
    __tablename__ = "study_rooms"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    room_code = Column(String(64), unique=True, nullable=False, index=True)
    title = Column(String(255), nullable=False)
    host_user_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="SET NULL", onupdate="CASCADE"),
        nullable=True,
        index=True,
    )
    host_name = Column(String(150), default="", nullable=False)
    xr_scene_type = Column(String(64), default="NEURAL_LAB_3D", nullable=False)
    course_id = Column(BIGINT(unsigned=True), nullable=True)
    current_lesson_id = Column(BIGINT(unsigned=True), nullable=True)
    playback_state = Column(String(32), default="paused", nullable=False)
    playback_time = Column(Float, default=0.0, nullable=False)
    playback_updated_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False, index=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    host = relationship("User")
    participants = relationship("StudyRoomParticipant", back_populates="room", cascade="all, delete-orphan")
    messages = relationship("StudyRoomMessage", back_populates="room", cascade="all, delete-orphan")


class StudyRoomParticipant(Base):
    __tablename__ = "study_room_participants"
    __table_args__ = (
        UniqueConstraint("room_id", "user_id", name="uq_study_room_participant"),
    )

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    room_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("study_rooms.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    role = Column(String(32), default="PARTICIPANT", nullable=False)
    is_online = Column(Boolean, default=True, nullable=False)
    joined_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    last_seen_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    room = relationship("StudyRoom", back_populates="participants")
    user = relationship("User")


class StudyRoomMessage(Base):
    __tablename__ = "study_room_messages"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    room_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("study_rooms.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="SET NULL", onupdate="CASCADE"),
        nullable=True,
        index=True,
    )
    sender_name = Column(String(150), nullable=False)
    sender_type = Column(String(32), default="USER", nullable=False)
    message = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)

    room = relationship("StudyRoom", back_populates="messages")
    user = relationship("User")


class DegreeInquiry(Base):
    __tablename__ = "degree_inquiries"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="SET NULL", onupdate="CASCADE"),
        nullable=True,
        index=True,
    )
    program_id = Column(String(100), nullable=False, index=True)
    program_title = Column(String(255), nullable=False)
    university = Column(String(255), nullable=True)
    full_name = Column(String(150), nullable=False)
    email = Column(String(255), nullable=False, index=True)
    phone = Column(String(50), nullable=True)
    education_level = Column(String(100), nullable=True)
    notes = Column(Text, nullable=True)
    status = Column(String(32), default="SUBMITTED", nullable=False, index=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)

    user = relationship("User")


class WebinarRegistration(Base):
    __tablename__ = "webinar_registrations"
    __table_args__ = (
        UniqueConstraint("webinar_id", "email", name="uq_webinar_email"),
    )

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="SET NULL", onupdate="CASCADE"),
        nullable=True,
        index=True,
    )
    webinar_id = Column(String(100), nullable=False, index=True)
    webinar_title = Column(String(255), nullable=False)
    full_name = Column(String(150), nullable=False)
    email = Column(String(255), nullable=False, index=True)
    phone = Column(String(50), nullable=True)
    status = Column(String(32), default="REGISTERED", nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)

    user = relationship("User")


class LearningActivityEvent(Base):
    __tablename__ = "learning_activity_events"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    event_type = Column(String(64), nullable=False, index=True)
    course_id = Column(BIGINT(unsigned=True), nullable=True, index=True)
    lesson_id = Column(BIGINT(unsigned=True), nullable=True, index=True)
    score = Column(Numeric(6, 2), nullable=True)
    metadata_json = Column(JSON, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)

    user = relationship("User")


class PartnerCourseProposal(Base):
    """Hồ sơ đăng ký khóa học / chương trình liên kết từ Trường Đại học, Cao đẳng & Đối tác Doanh nghiệp."""
    __tablename__ = "partner_course_proposals"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="SET NULL", onupdate="CASCADE"),
        nullable=True,
        index=True,
    )
    organization_type = Column(String(32), default="UNIVERSITY", nullable=False, index=True)
    institution_name = Column(String(255), nullable=False)
    institution_short = Column(String(64), nullable=True)
    website_url = Column(String(500), nullable=True)
    contact_name = Column(String(150), nullable=False)
    contact_role = Column(String(150), nullable=True)
    contact_email = Column(String(255), nullable=False, index=True)
    contact_phone = Column(String(50), nullable=True)
    partnership_goal = Column(String(255), nullable=False)
    course_title = Column(String(255), nullable=False)
    program_level = Column(String(64), default="CERTIFICATE", nullable=False)
    category = Column(String(120), nullable=False, index=True)
    duration_display = Column(String(100), nullable=True)
    tuition_display = Column(String(150), nullable=True)
    expected_students = Column(Integer, default=100, nullable=False)
    enterprise_partners = Column(String(500), nullable=True)
    syllabus_summary = Column(Text, nullable=False)
    banner_url = Column(String(500), nullable=True)
    status = Column(String(32), default="PENDING", nullable=False, index=True)
    admin_note = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False, index=True)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    user = relationship("User")

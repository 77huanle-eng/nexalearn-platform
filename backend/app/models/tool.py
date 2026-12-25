from datetime import datetime
import enum
from sqlalchemy import Column, String, Text, Integer, Boolean, Numeric, DateTime, Enum, ForeignKey, JSON, UniqueConstraint
from sqlalchemy.dialects.mysql import BIGINT
from sqlalchemy.orm import relationship
from app.db.base import Base


class StepStatus(str, enum.Enum):
    PENDING = "PENDING"
    RUNNING = "RUNNING"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    SKIPPED = "SKIPPED"


class ToolExecutionStatus(str, enum.Enum):
    RUNNING = "RUNNING"
    SUCCESS = "SUCCESS"
    FAILED = "FAILED"
    TIMEOUT = "TIMEOUT"


class TaskStep(Base):
    __tablename__ = "task_steps"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    task_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("tasks.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    step_order = Column(Integer, nullable=False)
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    tool_name = Column(String(100), nullable=False)
    status = Column(Enum(StepStatus), default=StepStatus.PENDING, nullable=False, index=True)
    input_data = Column(JSON, nullable=True)
    output_data = Column(JSON, nullable=True)
    retry_count = Column(Integer, default=0, nullable=False)
    max_retries = Column(Integer, default=3, nullable=False)
    error_message = Column(Text, nullable=True)
    started_at = Column(DateTime, nullable=True)
    completed_at = Column(DateTime, nullable=True)

    # Relationships
    task = relationship("Task", back_populates="steps")
    tool_executions = relationship(
        "ToolExecution", back_populates="step", cascade="all, delete-orphan"
    )
    dependencies = relationship(
        "TaskDependency", foreign_keys="TaskDependency.step_id", cascade="all, delete-orphan"
    )


class TaskDependency(Base):
    """Lưu phụ thuộc đồ thị DAG giữa các bước theo Class Diagram Task Management."""
    __tablename__ = "task_dependencies"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    step_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("task_steps.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
    )
    depends_on_step_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("task_steps.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
    )


class ToolExecution(Base):
    __tablename__ = "tool_executions"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    task_step_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("task_steps.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    tool_name = Column(String(100), nullable=False)
    input_payload = Column(JSON, nullable=True)
    output_payload = Column(JSON, nullable=True)
    status = Column(
        Enum(ToolExecutionStatus), default=ToolExecutionStatus.RUNNING, nullable=False
    )
    attempt_number = Column(Integer, default=1, nullable=False)
    execution_time_ms = Column(BIGINT, nullable=True)
    error_log = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    step = relationship("TaskStep", back_populates="tool_executions")
    attempts = relationship("ToolExecutionAttempt", back_populates="tool_execution", cascade="all, delete-orphan")


class ToolExecutionAttempt(Base):
    """Lưu lịch sử retry chi tiết theo Class Diagram Evidence and Observability."""
    __tablename__ = "tool_execution_attempts"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    tool_execution_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("tool_executions.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
    )
    attempt_no = Column(Integer, nullable=False)
    status = Column(String(50), nullable=False)
    error_message = Column(Text, nullable=True)
    duration_ms = Column(BIGINT, nullable=True)

    tool_execution = relationship("ToolExecution", back_populates="attempts")


class LLMRequestLog(Base):
    """Lưu nhật ký gọi LLM API (tokens, model, chi phí) theo Class Diagram Evidence."""
    __tablename__ = "llm_request_logs"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    task_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("tasks.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=True,
        index=True,
    )
    user_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="SET NULL", onupdate="CASCADE"),
        nullable=True,
        index=True,
    )
    feature = Column(String(100), nullable=True, index=True)
    provider = Column(String(50), default="Google", nullable=False)
    model = Column(String(100), nullable=False)
    input_tokens = Column(BIGINT, default=0, nullable=False)
    output_tokens = Column(BIGINT, default=0, nullable=False)
    estimated_cost = Column(Numeric(10, 6), default=0.0, nullable=False)
    status = Column(String(50), default="SUCCESS", nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class ForumThread(Base):
    __tablename__ = "forum_threads"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    course_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("courses.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=True,
        index=True,
    )
    lesson_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("lessons.id", ondelete="SET NULL", onupdate="CASCADE"),
        nullable=True,
        index=True,
    )
    user_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="SET NULL", onupdate="CASCADE"),
        nullable=True,
        index=True,
    )
    author_name = Column(String(150), nullable=False)
    author_role = Column(String(50), default="STUDENT", nullable=False)
    title = Column(String(500), nullable=False)
    content = Column(Text, nullable=False)
    upvotes = Column(Integer, default=0, nullable=False)
    views = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    replies = relationship(
        "ForumReply",
        back_populates="thread",
        cascade="all, delete-orphan",
        order_by="ForumReply.created_at",
    )
    upvote_records = relationship(
        "ForumUpvote",
        back_populates="thread",
        cascade="all, delete-orphan",
    )
    user = relationship("User")
    course = relationship("Course")
    lesson = relationship("Lesson")


class ForumReply(Base):
    __tablename__ = "forum_replies"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    thread_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("forum_threads.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="SET NULL", onupdate="CASCADE"),
        nullable=True,
        index=True,
    )
    author_name = Column(String(150), nullable=False)
    author_role = Column(String(50), default="STUDENT", nullable=False)
    is_ai = Column(Boolean, default=False, nullable=False)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    thread = relationship("ForumThread", back_populates="replies")
    user = relationship("User")


class ForumUpvote(Base):
    __tablename__ = "forum_upvotes"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    thread_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("forum_threads.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    __table_args__ = (
        UniqueConstraint("thread_id", "user_id", name="uq_forum_upvote_thread_user"),
    )

    thread = relationship("ForumThread", back_populates="upvote_records")
    user = relationship("User")

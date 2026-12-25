from datetime import datetime
import enum
from sqlalchemy import Column, String, Text, Boolean, Integer, DateTime, Enum, ForeignKey, JSON
from sqlalchemy.dialects.mysql import BIGINT
from sqlalchemy.orm import relationship
from app.db.base import Base


class TaskStatus(str, enum.Enum):
    PENDING = "PENDING"
    PLANNING = "PLANNING"
    WAITING_PLAN_APPROVAL = "WAITING_PLAN_APPROVAL"
    READY = "READY"
    RUNNING = "RUNNING"
    WAITING_APPROVAL = "WAITING_APPROVAL"
    NEEDS_REVISION = "NEEDS_REVISION"
    APPROVED = "APPROVED"
    COMPLETED = "COMPLETED"
    FAILED = "FAILED"
    CANCELLED = "CANCELLED"


class Task(Base):
    __tablename__ = "tasks"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="RESTRICT", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    goal = Column(Text, nullable=False)
    status = Column(Enum(TaskStatus), default=TaskStatus.PENDING, nullable=False, index=True)
    deliverables_config = Column(JSON, nullable=True)
    email_delivery = Column(Boolean, default=False, nullable=False)
    recipient_email = Column(String(255), nullable=True)
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    # Relationships
    user = relationship("User", back_populates="tasks")
    steps = relationship(
        "TaskStep", back_populates="task", cascade="all, delete-orphan",
        order_by="TaskStep.step_order",
    )
    sources = relationship("Source", back_populates="task", cascade="all, delete-orphan")
    artifacts = relationship("Artifact", back_populates="task", cascade="all, delete-orphan")
    approvals = relationship("Approval", back_populates="task", cascade="all, delete-orphan")
    email_logs = relationship("EmailLog", back_populates="task", cascade="all, delete-orphan")
    plans = relationship("TaskPlan", back_populates="task", cascade="all, delete-orphan")
    checkpoints = relationship("ExecutionCheckpoint", back_populates="task", cascade="all, delete-orphan")


class TaskPlan(Base):
    """Lưu các phiên bản kế hoạch AI theo SD-01 và Class Diagram Planning."""
    __tablename__ = "task_plans"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    task_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("tasks.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    version = Column(Integer, default=1, nullable=False)
    plan_json = Column(JSON, nullable=False)
    status = Column(String(50), default="ACTIVE", nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    task = relationship("Task", back_populates="plans")


class ExecutionCheckpoint(Base):
    """Lưu checkpoint cho LangGraph phục hồi khi lỗi theo SD-06."""
    __tablename__ = "execution_checkpoints"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    task_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("tasks.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    thread_id = Column(String(100), nullable=False)
    checkpoint_ref = Column(String(255), nullable=False)
    state_snapshot = Column(JSON, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    task = relationship("Task", back_populates="checkpoints")

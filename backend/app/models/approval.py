from datetime import datetime
import enum
from sqlalchemy import Column, String, Text, Boolean, Integer, DateTime, Enum, ForeignKey
from sqlalchemy.dialects.mysql import BIGINT
from sqlalchemy.orm import relationship
from app.db.base import Base


class ApprovalType(str, enum.Enum):
    PLAN_APPROVAL = "PLAN_APPROVAL"
    DELIVERABLE_APPROVAL = "DELIVERABLE_APPROVAL"


class ApprovalStatus(str, enum.Enum):
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"
    NEEDS_REVISION = "NEEDS_REVISION"


class ApprovalPolicy(Base):
    __tablename__ = "approval_policies"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    approval_type = Column(String(100), nullable=False)
    is_required = Column(Boolean, default=True, nullable=False)
    timeout_minutes = Column(Integer, default=1440, nullable=False)


class Approval(Base):
    __tablename__ = "approvals"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    task_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("tasks.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="RESTRICT", onupdate="CASCADE"),
        nullable=False,
    )
    approval_type = Column(Enum(ApprovalType), nullable=False)
    status = Column(Enum(ApprovalStatus), default=ApprovalStatus.PENDING, nullable=False)
    feedback = Column(Text, nullable=True)
    decided_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    task = relationship("Task", back_populates="approvals")
    user = relationship("User", back_populates="approvals")
    decisions = relationship("ApprovalDecision", back_populates="approval", cascade="all, delete-orphan")


class ApprovalDecision(Base):
    __tablename__ = "approval_decisions"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    approval_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("approvals.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
    )
    decision = Column(String(50), nullable=False)
    comment = Column(Text, nullable=True)
    decided_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    approval = relationship("Approval", back_populates="decisions")

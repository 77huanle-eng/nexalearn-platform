from datetime import datetime
import enum
from sqlalchemy import Column, String, Text, DateTime, Enum, ForeignKey
from sqlalchemy.dialects.mysql import BIGINT
from sqlalchemy.orm import relationship
from app.db.base import Base


class EmailStatus(str, enum.Enum):
    PENDING = "PENDING"
    SENT = "SENT"
    FAILED = "FAILED"


class EmailLog(Base):
    __tablename__ = "email_logs"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    task_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("tasks.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    recipient = Column(String(255), nullable=False)
    subject = Column(String(500), nullable=False)
    status = Column(Enum(EmailStatus), default=EmailStatus.PENDING, nullable=False)
    n8n_execution_id = Column(String(100), nullable=True)
    error_details = Column(Text, nullable=True)
    sent_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    task = relationship("Task", back_populates="email_logs")
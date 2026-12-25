from datetime import datetime
import enum
from sqlalchemy import Column, String, Text, Integer, DateTime, Enum, JSON
from sqlalchemy.dialects.mysql import BIGINT
from app.db.base import Base


class OutboxStatus(str, enum.Enum):
    PENDING = "PENDING"
    PUBLISHED = "PUBLISHED"
    FAILED = "FAILED"


class OutboxEvent(Base):
    __tablename__ = "outbox_events"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    event_type = Column(String(100), nullable=False)
    aggregate_id = Column(String(100), nullable=False)
    payload = Column(JSON, nullable=False)
    status = Column(Enum(OutboxStatus), default=OutboxStatus.PENDING, nullable=False, index=True)
    retry_count = Column(Integer, default=0, nullable=False)
    last_error = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)
    published_at = Column(DateTime, nullable=True)


class IdempotencyRecord(Base):
    __tablename__ = "idempotency_records"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    idempotency_key = Column(String(255), unique=True, nullable=False, index=True)
    operation = Column(String(100), nullable=False)
    response_payload = Column(JSON, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)


class WorkflowEvent(Base):
    """Lưu trữ lịch sử event cho n8n orchestration."""
    __tablename__ = "workflow_events"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    event_name = Column(String(100), nullable=False)
    payload = Column(JSON, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

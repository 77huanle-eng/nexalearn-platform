from datetime import datetime
from sqlalchemy import Column, String, Numeric, DateTime, ForeignKey
from sqlalchemy.dialects.mysql import BIGINT, MEDIUMTEXT
from sqlalchemy.orm import relationship
from app.db.base import Base


class Source(Base):
    __tablename__ = "sources"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    task_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("tasks.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    url = Column(String(2048), nullable=False)
    url_hash = Column(String(64), nullable=False, index=True)
    title = Column(String(500), nullable=True)
    content_summary = Column(MEDIUMTEXT, nullable=True)
    published_date = Column(String(100), nullable=True)
    reliability_score = Column(Numeric(3, 2), default=1.00, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    task = relationship("Task", back_populates="sources")
    citations = relationship("ArtifactCitation", back_populates="source", cascade="all, delete-orphan")
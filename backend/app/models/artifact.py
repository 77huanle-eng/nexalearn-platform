from datetime import datetime
import enum
from sqlalchemy import Column, String, Text, Integer, Boolean, DateTime, Enum, ForeignKey, JSON
from sqlalchemy.dialects.mysql import BIGINT
from sqlalchemy.orm import relationship
from app.db.base import Base


class ArtifactType(str, enum.Enum):
    DOCX = "DOCX"
    XLSX = "XLSX"
    PDF = "PDF"
    CSV = "CSV"


class ReportTemplate(Base):
    __tablename__ = "report_templates"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    name = Column(String(100), nullable=False)
    template_type = Column(String(50), nullable=False)
    structure_json = Column(JSON, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)


class Artifact(Base):
    __tablename__ = "artifacts"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    task_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("tasks.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    filename = Column(String(255), nullable=False)
    artifact_type = Column(Enum(ArtifactType), nullable=False)
    file_path = Column(String(1000), nullable=False)
    file_size_bytes = Column(BIGINT, default=0, nullable=False)
    checksum_sha256 = Column(String(64), nullable=False)
    version = Column(Integer, default=1, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    task = relationship("Task", back_populates="artifacts")
    citations = relationship("ArtifactCitation", back_populates="artifact", cascade="all, delete-orphan")


class ArtifactCitation(Base):
    __tablename__ = "artifact_citations"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    artifact_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("artifacts.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    source_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("sources.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    section_name = Column(String(255), nullable=True)
    excerpt = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    artifact = relationship("Artifact", back_populates="citations")
    source = relationship("Source", back_populates="citations")

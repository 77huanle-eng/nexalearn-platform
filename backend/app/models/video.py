from datetime import datetime
from sqlalchemy import Column, String, Text, Integer, Boolean, DateTime, ForeignKey
from sqlalchemy.dialects.mysql import BIGINT, LONGTEXT
from sqlalchemy.orm import relationship
from app.db.base import Base


class VideoAsset(Base):
    __tablename__ = "video_assets"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    lesson_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("lessons.id", ondelete="CASCADE", onupdate="CASCADE"),
        unique=True,
        nullable=False,
    )
    file_path = Column(String(1000), nullable=False)
    file_size_bytes = Column(BIGINT, default=0, nullable=False)
    mime_type = Column(String(100), default="video/mp4", nullable=False)
    duration_seconds = Column(Integer, default=0, nullable=False)

    lesson = relationship("Lesson", back_populates="video_asset")
    subtitles = relationship("VideoSubtitle", back_populates="video_asset", cascade="all, delete-orphan")


class VideoSubtitle(Base):
    __tablename__ = "video_subtitles"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    video_asset_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("video_assets.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
        index=True,
    )
    language_code = Column(String(10), default="vi", nullable=False)
    vtt_file_path = Column(String(1000), nullable=False)
    full_transcript = Column(LONGTEXT, nullable=True)

    video_asset = relationship("VideoAsset", back_populates="subtitles")


class VideoProgress(Base):
    __tablename__ = "video_progress"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
    )
    lesson_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("lessons.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
    )
    last_position_seconds = Column(Integer, default=0, nullable=False)
    verified_watch_seconds = Column(Integer, default=0, server_default="0", nullable=False)
    last_heartbeat_at = Column(DateTime, nullable=True)
    is_completed = Column(Boolean, default=False, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False)

    user = relationship("User", back_populates="video_progresses")
    lesson = relationship("Lesson", back_populates="progresses")


class VideoNote(Base):
    __tablename__ = "video_notes"

    id = Column(BIGINT(unsigned=True), primary_key=True, autoincrement=True)
    user_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("users.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
    )
    lesson_id = Column(
        BIGINT(unsigned=True),
        ForeignKey("lessons.id", ondelete="CASCADE", onupdate="CASCADE"),
        nullable=False,
    )
    timestamp_seconds = Column(Integer, default=0, nullable=False)
    content = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow, nullable=False)

    user = relationship("User", back_populates="video_notes")
    lesson = relationship("Lesson", back_populates="notes")

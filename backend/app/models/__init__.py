import logging
from sqlalchemy import event, inspect, text

from app.db.base import Base
from app.models.user import User, UserRole, Role, UsageQuota, StudentProfile
from app.models.course import Course, CourseModule, Lesson, CourseLevel, LessonType, InterviewQuestion, Enrollment
from app.models.video import VideoAsset, VideoSubtitle, VideoProgress, VideoNote
from app.models.assessment import Quiz, QuizQuestion, QuizSubmission, Certificate
from app.models.task import Task, TaskStatus, TaskPlan, ExecutionCheckpoint
from app.models.tool import (
    TaskStep, StepStatus, TaskDependency,
    ToolExecution, ToolExecutionStatus, ToolExecutionAttempt, LLMRequestLog,
    ForumThread, ForumReply, ForumUpvote,
)
from app.models.source import Source
from app.models.artifact import Artifact, ArtifactCitation, ArtifactType, ReportTemplate
from app.models.approval import Approval, ApprovalType, ApprovalStatus, ApprovalPolicy, ApprovalDecision
from app.models.email_log import EmailLog, EmailStatus
from app.models.audit_log import AuditLog, SystemConfig
from app.models.resilience import OutboxEvent, IdempotencyRecord, OutboxStatus, WorkflowEvent
from app.models.payment import Order, OrderStatus
from app.models.platform_sync import (
    Notification,
    WalletTransaction,
    SandboxSubmission,
    SandboxStudyGroup,
    SandboxGroupMember,
    SandboxContest,
    SandboxContestRegistration,
    StudyRoom,
    StudyRoomParticipant,
    StudyRoomMessage,
    DegreeInquiry,
    WebinarRegistration,
    LearningActivityEvent,
    PartnerCourseProposal,
)

logger = logging.getLogger(__name__)

_schema_sync_running = False


def _apply_column_migrations(bind_engine) -> dict:
    """Idempotent ALTER TABLE updates for existing MySQL schemas without dropping data."""
    global _schema_sync_running
    if _schema_sync_running:
        return {"skipped": True}

    _schema_sync_running = True
    actions = []
    try:
        inspector = inspect(bind_engine)
        dialect_name = (bind_engine.dialect.name or "").lower()
        if "llm_request_logs" in inspector.get_table_names() and dialect_name in ("mysql", "mariadb"):
            cols = {c["name"]: c for c in inspector.get_columns("llm_request_logs")}
            indexes = {idx.get("name") for idx in inspector.get_indexes("llm_request_logs")}
            with bind_engine.begin() as conn:
                task_col = cols.get("task_id")
                if task_col is not None and not task_col.get("nullable", True):
                    conn.execute(
                        text("ALTER TABLE llm_request_logs MODIFY COLUMN task_id BIGINT UNSIGNED NULL")
                    )
                    actions.append("llm_request_logs.task_id -> NULLABLE")

                if "user_id" not in cols:
                    conn.execute(
                        text("ALTER TABLE llm_request_logs ADD COLUMN user_id BIGINT UNSIGNED NULL")
                    )
                    actions.append("llm_request_logs.user_id added")

                if "ix_llm_request_logs_user_id" not in indexes:
                    try:
                        conn.execute(
                            text("CREATE INDEX ix_llm_request_logs_user_id ON llm_request_logs (user_id)")
                        )
                        actions.append("ix_llm_request_logs_user_id created")
                    except Exception:
                        pass

                if "feature" not in cols:
                    conn.execute(
                        text("ALTER TABLE llm_request_logs ADD COLUMN feature VARCHAR(100) NULL")
                    )
                    actions.append("llm_request_logs.feature added")

                if "ix_llm_request_logs_feature" not in indexes:
                    try:
                        conn.execute(
                            text("CREATE INDEX ix_llm_request_logs_feature ON llm_request_logs (feature)")
                        )
                        actions.append("ix_llm_request_logs_feature created")
                    except Exception:
                        pass

        table_names = set(inspector.get_table_names())
        if dialect_name in ("mysql", "mariadb"):
            if "users" in table_names:
                user_cols = {c["name"] for c in inspector.get_columns("users")}
                user_alter_stmts = [
                    ("totp_secret", "ALTER TABLE users ADD COLUMN totp_secret VARCHAR(64) NULL"),
                    ("totp_enabled", "ALTER TABLE users ADD COLUMN totp_enabled TINYINT(1) NOT NULL DEFAULT 0"),
                    ("timezone", "ALTER TABLE users ADD COLUMN timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Ho_Chi_Minh'"),
                    ("sound_enabled", "ALTER TABLE users ADD COLUMN sound_enabled TINYINT(1) NOT NULL DEFAULT 1"),
                    ("linked_accounts_json", "ALTER TABLE users ADD COLUMN linked_accounts_json JSON NULL"),
                    ("vip_plan", "ALTER TABLE users ADD COLUMN vip_plan VARCHAR(50) NULL"),
                    ("vip_expires_at", "ALTER TABLE users ADD COLUMN vip_expires_at DATETIME NULL"),
                ]
                with bind_engine.begin() as conn:
                    for col_name, ddl in user_alter_stmts:
                        if col_name not in user_cols:
                            conn.execute(text(ddl))
                            actions.append(f"users.{col_name} added")

            if "student_profiles" in table_names:
                profile_cols = {c["name"] for c in inspector.get_columns("student_profiles")}
                profile_alter_stmts = [
                    ("learning_goals_json", "ALTER TABLE student_profiles ADD COLUMN learning_goals_json JSON NULL"),
                    ("bookmarks_json", "ALTER TABLE student_profiles ADD COLUMN bookmarks_json JSON NULL"),
                ]
                with bind_engine.begin() as conn:
                    for col_name, ddl in profile_alter_stmts:
                        if col_name not in profile_cols:
                            conn.execute(text(ddl))
                            actions.append(f"student_profiles.{col_name} added")
    except Exception as exc:
        logger.warning(f"[SchemaSync] Non-fatal schema check notice: {exc}")
        return {"ok": False, "error": str(exc), "actions": actions}
    finally:
        _schema_sync_running = False

    return {"ok": True, "actions": actions}


def sync_mysql_schema(bind_engine=None) -> dict:
    """Safely create missing tables and apply idempotent column migrations."""
    if bind_engine is None:
        from app.db.session import engine as default_engine
        bind_engine = default_engine

    Base.metadata.create_all(bind=bind_engine)
    return _apply_column_migrations(bind_engine)


def ensure_sync_schema(bind_engine=None) -> dict:
    """Idempotent schema sync helper for startup and standalone schema updates."""
    return sync_mysql_schema(bind_engine=bind_engine)


@event.listens_for(Base.metadata, "after_create")
def _on_metadata_after_create(target, connection, **kw):
    """Automatically ensure existing tables (like llm_request_logs) are synced on create_all()."""
    if not _schema_sync_running:
        _apply_column_migrations(connection.engine)


__all__ = [
    "Base",
    "User", "UserRole", "Role", "UsageQuota", "StudentProfile",
    "Course", "CourseModule", "Lesson", "CourseLevel", "LessonType", "InterviewQuestion", "Enrollment",
    "VideoAsset", "VideoSubtitle", "VideoProgress", "VideoNote",
    "Quiz", "QuizQuestion", "QuizSubmission", "Certificate",
    "Task", "TaskStatus", "TaskPlan", "ExecutionCheckpoint",
    "TaskStep", "StepStatus", "TaskDependency",
    "ToolExecution", "ToolExecutionStatus", "ToolExecutionAttempt", "LLMRequestLog",
    "ForumThread", "ForumReply", "ForumUpvote",
    "Source",
    "Artifact", "ArtifactCitation", "ArtifactType", "ReportTemplate",
    "Approval", "ApprovalType", "ApprovalStatus", "ApprovalPolicy", "ApprovalDecision",
    "EmailLog", "EmailStatus",
    "AuditLog", "SystemConfig",
    "OutboxEvent", "IdempotencyRecord", "OutboxStatus", "WorkflowEvent",
    "Order", "OrderStatus",
    "Notification",
    "WalletTransaction",
    "SandboxSubmission",
    "SandboxStudyGroup",
    "SandboxGroupMember",
    "SandboxContest",
    "SandboxContestRegistration",
    "StudyRoom",
    "StudyRoomParticipant",
    "StudyRoomMessage",
    "DegreeInquiry",
    "WebinarRegistration",
    "LearningActivityEvent",
    "PartnerCourseProposal",
    "sync_mysql_schema",
    "ensure_sync_schema",
]

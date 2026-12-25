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
        dialect_name = (bind_engine.dialect.name or "").lower()
        if dialect_name not in ("mysql", "mariadb"):
            return {"ok": True, "actions": actions}

        # Inspect metadata on a single connection and commit/release before issuing ALTER TABLEs
        # so the inspection transaction never blocks DDL with a table metadata lock.
        pending_ddls = []
        with bind_engine.connect() as inspect_conn:
            inspector = inspect(inspect_conn)
            table_names = set(inspector.get_table_names())

            if "llm_request_logs" in table_names:
                cols = {c["name"]: c for c in inspector.get_columns("llm_request_logs")}
                indexes = {idx.get("name") for idx in inspector.get_indexes("llm_request_logs")}
                task_col = cols.get("task_id")
                if task_col is not None and not task_col.get("nullable", True):
                    pending_ddls.append((
                        "ALTER TABLE llm_request_logs MODIFY COLUMN task_id BIGINT UNSIGNED NULL",
                        "llm_request_logs.task_id -> NULLABLE",
                        False,
                    ))
                if "user_id" not in cols:
                    pending_ddls.append((
                        "ALTER TABLE llm_request_logs ADD COLUMN user_id BIGINT UNSIGNED NULL",
                        "llm_request_logs.user_id added",
                        False,
                    ))
                if "ix_llm_request_logs_user_id" not in indexes:
                    pending_ddls.append((
                        "CREATE INDEX ix_llm_request_logs_user_id ON llm_request_logs (user_id)",
                        "ix_llm_request_logs_user_id created",
                        True,
                    ))
                if "feature" not in cols:
                    pending_ddls.append((
                        "ALTER TABLE llm_request_logs ADD COLUMN feature VARCHAR(100) NULL",
                        "llm_request_logs.feature added",
                        False,
                    ))
                if "ix_llm_request_logs_feature" not in indexes:
                    pending_ddls.append((
                        "CREATE INDEX ix_llm_request_logs_feature ON llm_request_logs (feature)",
                        "ix_llm_request_logs_feature created",
                        True,
                    ))

            if "users" in table_names:
                user_cols = {c["name"] for c in inspector.get_columns("users")}
                user_alter_stmts = [
                    ("auth_session_version", "ALTER TABLE users ADD COLUMN auth_session_version INT NOT NULL DEFAULT 0"),
                    ("email_verified_at", "ALTER TABLE users ADD COLUMN email_verified_at DATETIME NULL"),
                    ("email_verification_sent_at", "ALTER TABLE users ADD COLUMN email_verification_sent_at DATETIME NULL"),
                    ("totp_secret", "ALTER TABLE users ADD COLUMN totp_secret VARCHAR(64) NULL"),
                    ("totp_enabled", "ALTER TABLE users ADD COLUMN totp_enabled TINYINT(1) NOT NULL DEFAULT 0"),
                    ("timezone", "ALTER TABLE users ADD COLUMN timezone VARCHAR(64) NOT NULL DEFAULT 'Asia/Ho_Chi_Minh'"),
                    ("sound_enabled", "ALTER TABLE users ADD COLUMN sound_enabled TINYINT(1) NOT NULL DEFAULT 1"),
                    ("linked_accounts_json", "ALTER TABLE users ADD COLUMN linked_accounts_json JSON NULL"),
                    ("vip_plan", "ALTER TABLE users ADD COLUMN vip_plan VARCHAR(50) NULL"),
                    ("vip_expires_at", "ALTER TABLE users ADD COLUMN vip_expires_at DATETIME NULL"),
                ]
                for col_name, ddl in user_alter_stmts:
                    if col_name not in user_cols:
                        pending_ddls.append((ddl, f"users.{col_name} added", False))

            if "video_progress" in table_names:
                video_cols = {c["name"] for c in inspector.get_columns("video_progress")}
                video_migrations = {
                    "verified_watch_seconds": "ALTER TABLE video_progress ADD COLUMN verified_watch_seconds INT NOT NULL DEFAULT 0",
                    "last_heartbeat_at": "ALTER TABLE video_progress ADD COLUMN last_heartbeat_at DATETIME NULL",
                }
                for column, ddl in video_migrations.items():
                    if column not in video_cols:
                        pending_ddls.append((ddl, f"video_progress.{column} added", False))

            if "student_profiles" in table_names:
                profile_cols = {c["name"] for c in inspector.get_columns("student_profiles")}
                profile_alter_stmts = [
                    ("learning_goals_json", "ALTER TABLE student_profiles ADD COLUMN learning_goals_json JSON NULL"),
                    ("bookmarks_json", "ALTER TABLE student_profiles ADD COLUMN bookmarks_json JSON NULL"),
                ]
                for col_name, ddl in profile_alter_stmts:
                    if col_name not in profile_cols:
                        pending_ddls.append((ddl, f"student_profiles.{col_name} added", False))

            inspect_conn.commit()

        if pending_ddls:
            with bind_engine.begin() as ddl_conn:
                for ddl, label, ignore_error in pending_ddls:
                    try:
                        ddl_conn.execute(text(ddl))
                        actions.append(label)
                    except Exception:
                        if not ignore_error:
                            raise
    except Exception as exc:
        logger.warning(f"[SchemaSync] Non-fatal schema check notice: {exc}")
        return {"ok": False, "error": str(exc), "actions": actions}
    finally:
        _schema_sync_running = False

    return {"ok": True, "actions": actions}


def sync_mysql_schema(bind_engine=None) -> dict:
    """Safely create missing tables and apply idempotent column migrations."""
    global _schema_sync_running
    if bind_engine is None:
        from app.db.session import engine as default_engine
        bind_engine = default_engine

    # Guard against recursive after_create while create_all still holds inspection locks.
    _schema_sync_running = True
    try:
        Base.metadata.create_all(bind=bind_engine)
    finally:
        _schema_sync_running = False
    return _apply_column_migrations(bind_engine)


def ensure_sync_schema(bind_engine=None) -> dict:
    """Idempotent schema sync helper for startup and standalone schema updates."""
    return sync_mysql_schema(bind_engine=bind_engine)


@event.listens_for(Base.metadata, "after_create")
def _on_metadata_after_create(target, connection, **kw):
    """Automatically ensure existing tables are synced if create_all() is called directly."""
    if not _schema_sync_running:
        return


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
